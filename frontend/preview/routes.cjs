const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..', 'app');
function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : e.name === 'page.tsx' ? [path.join(dir, e.name)] : []));
}
module.exports = function routes() {
  return walk(root).map((file) => {
    const parts = path.relative(root, path.dirname(file)).split(path.sep).filter(Boolean);
    const url = '/' + parts.filter((p) => !/^\(.*\)$/.test(p)).join('/');
    const layouts = parts.map((_, i) => path.join(root, ...parts.slice(0, i + 1), 'layout.tsx')).filter(fs.existsSync);
    return { url, file, layouts };
  }).sort((a, b) => (a.url.match(/\[/g) || []).length - (b.url.match(/\[/g) || []).length || a.url.localeCompare(b.url));
};
