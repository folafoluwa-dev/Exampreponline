/* Visits every route in the preview build and reports crashes, console errors, overflow and contract violations. */
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const { create } = require('../preview/server.cjs');
const routes = require('../preview/routes.cjs')();
const roleFor = (u) => (u.startsWith('/admin') ? 'ADMIN' : u.startsWith('/teacher/') || u === '/teacher' ? 'TEACHER' : u.startsWith('/student') ? 'STUDENT' : '');
(async () => {
  const server = create(); await new Promise((r) => server.listen(0, r));
  const base = `http://localhost:${server.address().port}`;
  const browser = await chromium.launch();
  const problems = [];
  const widths = process.argv.includes('--quick') ? [1440] : [390, 768, 1440];
  for (const mode of ['data', 'empty', 'error']) {
    for (const width of mode === 'data' ? widths : [390]) {
      for (const role of ['', 'STUDENT', 'TEACHER', 'ADMIN']) {
        const ctx = await browser.newContext({ viewport: { width, height: 900 } });
        await ctx.addCookies([{ name: 'fixture_mode', value: mode, url: base }, ...(role ? [{ name: 'fixture_role', value: role, url: base }] : [])]);
        const page = await ctx.newPage();
        let errors = [];
        page.on('pageerror', (e) => errors.push(e.message));
        page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 300)); });
        for (const r of routes.filter((x) => roleFor(x.url) === role)) {
          const url = r.url.replace(/\[slug\]/g, r.url.startsWith('/examinations') ? 'jamb' : 'fixture-1').replace(/\[\w+\]/g, 'fixture-1');
          errors = [];
          await page.goto(base + url + (url === '/verify-email' || url === '/reset-password' ? '?token=x' : ''));
          await page.waitForLoadState('networkidle');
          const info = await page.evaluate(() => ({ text: document.body.innerText.trim().length, over: document.documentElement.scrollWidth - window.innerWidth, broken: [...document.images].filter((i) => i.complete && !i.naturalWidth).length }));
          const tag = `[${mode} ${width}] ${r.url}`;
          errors.forEach((e) => problems.push(`${tag}: ${e}`));
          if (info.text < 20) problems.push(`${tag}: page is blank`);
          if (info.over > 1) problems.push(`${tag}: horizontal overflow ${info.over}px`);
          if (info.broken) problems.push(`${tag}: ${info.broken} broken image(s)`);
        }
        await ctx.close();
      }
    }
  }
  const v = await (await fetch(base + '/__violations')).json();
  [...new Set(v)].forEach((x) => problems.push(x));
  await browser.close(); server.close();
  console.log(`${routes.length} routes checked.`);
  if (problems.length) { console.log(`${problems.length} problem(s):\n` + [...new Set(problems)].join('\n')); process.exitCode = 1; } else console.log('No problems found.');
})();
