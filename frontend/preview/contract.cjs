/* Parses docs/api-contract.txt (a condensed copy of the supplied API reference). */
const fs = require('fs'), path = require('path');
function load() {
  const text = fs.readFileSync(path.join(__dirname, '..', 'docs', 'api-contract.txt'), 'utf8');
  const list = [];
  for (const block of text.split(/^(?=#\d+ )/m)) {
    const h = block.match(/^#(\d+) (\w+) (\S+)/);
    if (!h) continue;
    const arrow = block.indexOf('->');
    const body = block.match(/^\s*body: (.*?)(?:\s*->.*)?$/m);
    list[+h[1]] = { auth: /\[public/.test(block.split('\n')[0]) ? 'Not declared (public)' : 'Required', method: h[2], path: h[3].replace(/^\/api\/v1/, ''), body: body ? body[1].trim() : '', type: arrow >= 0 ? block.slice(arrow + 2).trim() : 'void' };
  }
  return list.filter(Boolean).map((e, _, all) => ({ ...e, re: new RegExp('^' + e.path.replace(/:\w+/g, '[^/]+') + '$'), literals: e.path.split('/').filter((s) => s && !s.startsWith(':')).length }));
}
/** Top-level field names of a documented request body, with required flags. */
function fields(body) {
  const out = []; let depth = 0, quote = false, cur = '';
  for (const c of body + ',') {
    if (c === '"') quote = !quote;
    if (!quote) { if ('{<(['.includes(c)) depth++; else if ('}>)]'.includes(c)) depth--; }
    if (c === ',' && !depth && !quote) { const m = cur.trim().match(/^([\w]+)(\?)?\s*:/); if (m) out.push({ name: m[1], required: !m[2] }); cur = ''; } else cur += c;
  }
  return out;
}
function match(list, method, p) {
  return list.filter((e) => e.method === method && e.re.test(p)).sort((a, b) => b.literals - a.literals)[0];
}
module.exports = { load, fields, match };
