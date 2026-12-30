// Derives UI logo variants from the supplied artwork: black becomes brand navy (or white on dark).
const sharp = require('sharp');
const src = 'public/brand/logo-original.png';
async function recolor(rgb) {
  const { data, info } = await sharp(src).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 4) {
    const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
    if (r > 245 && g > 245 && b > 245) { data[i + 3] = 0; continue; }
    const neutral = Math.max(r, g, b) - Math.min(r, g, b) < 24;
    if (neutral) {
      // anti-aliased grey/black pixels: darkness becomes opacity of the target colour
      const alpha = Math.min(255, Math.round(((255 - (r + g + b) / 3) / (255 - 17)) * 255));
      data[i] = rgb[0]; data[i + 1] = rgb[1]; data[i + 2] = rgb[2];
      data[i + 3] = Math.min(data[i + 3], alpha);
    }
  }
  return sharp(data, { raw: info }).png().toBuffer();
}
(async () => {
  const { width, height } = await sharp(src).metadata();
  for (const [name, rgb] of [['navy', [16, 39, 92]], ['white', [255, 255, 255]]]) {
    const full = await recolor(rgb);
    await sharp(full).resize(640).png().toFile(`public/brand/logo-${name}.png`);
    const crop = (top, h) => sharp(full).extract({ left: 0, top: Math.round(height * top), width, height: Math.round(height * h) }).png().toBuffer();
    const mark = await sharp(await crop(0, 0.635)).trim().resize({ height: 112 }).png().toBuffer();
    const word = await sharp(await crop(0.66, 0.34)).trim().resize({ height: 92 }).png().toBuffer();
    const m = await sharp(mark).metadata(), w = await sharp(word).metadata();
    await sharp({ create: { width: m.width + w.width + 24, height: 112, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .composite([{ input: mark, left: 0, top: 0 }, { input: word, left: m.width + 24, top: 10 }])
      .png().toFile(`public/brand/lockup-${name}.png`);
    if (name === 'navy') await sharp(mark).resize(96, 96, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toFile('public/brand/icon.png');
  }
})();
