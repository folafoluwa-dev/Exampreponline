/* Local preview server: serves the bundle and a TEST-ONLY fixture API shaped by the API reference. Never deploy. */
const http = require('http'), fs = require('fs'), path = require('path');
const { load, fields, match } = require('./contract.cjs');
const { sample, enrich } = require('./fixtures.cjs');
const root = path.join(__dirname, '..');
const endpoints = load();
const violations = [];
const html = (role) => `<!doctype html><html lang="en-NG"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>ExamPrepOnline preview (test data)</title><link rel="icon" href="/icon.png"><link rel="stylesheet" href="/style.css"></head><body><div id="root"></div><script src="/bundle.js"></script></body></html>`;
const TYPES = { '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.ttf': 'font/ttf', '.map': 'application/json' };
const send = (res, code, body) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(body === undefined ? '' : JSON.stringify(body)); };
function api(req, res, url, raw) {
  const cookie = Object.fromEntries((req.headers.cookie || '').split(';').map((c) => c.trim().split('=')));
  const role = cookie.fixture_role, mode = cookie.fixture_mode;
  const p = url.pathname.slice('/api/v1'.length);
  const e = match(endpoints, req.method, p);
  if (!e) { violations.push(`Undocumented request: ${req.method} ${p}`); return send(res, 404, { message: 'Not documented' }); }
  if (req.method !== 'GET' && e.body && /application\/json/.test(req.headers['content-type'] || '') && raw) {
    const spec = fields(e.body), data = JSON.parse(raw);
    if (spec.length) {
      for (const k of Object.keys(data)) if (!spec.some((f) => f.name === k)) violations.push(`${req.method} ${e.path}: undocumented body field "${k}"`);
      for (const f of spec) if (f.required && data[f.name] === undefined) violations.push(`${req.method} ${e.path}: missing required field "${f.name}"`);
    }
  }
  if ((p === '/auth/me' || p === '/auth/refresh') && !role) return send(res, 401, { message: 'Unauthorized' });
  if (p === '/auth/me') return send(res, 200, { id: `fixture-${role}`, role, status: 'ACTIVE', firstName: 'Test', lastName: role[0] + role.slice(1).toLowerCase(), email: `${role.toLowerCase()}@example.test`, emailVerifiedAt: new Date().toISOString(), createdAt: new Date().toISOString(), permissions: [] });
  if (mode === 'error' && !p.startsWith('/auth/')) return send(res, 500, { message: 'Test failure' });
  let body = enrich(e, sample(e.type, '', endpoints));
  if (mode === 'empty' && req.method === 'GET') {
    if (Array.isArray(body)) body = [];
    else if (body && Array.isArray(body.data)) body = { data: [], meta: { page: 1, limit: 15, total: 0, totalPages: 0 } };
    else if (body && Array.isArray(body.items)) body = { items: [], meta: { page: 1, limit: 15, total: 0, totalPages: 0 } };
  }
  return send(res, req.method === 'POST' ? 201 : 200, body);
}
function create() {
  return http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    if (url.pathname === '/__violations') return send(res, 200, violations.splice(0));
    if (url.pathname.startsWith('/api/v1/')) { let raw = ''; req.on('data', (c) => (raw += c)); req.on('end', () => { try { api(req, res, url, raw); } catch (e) { violations.push(`Fixture error ${req.method} ${url.pathname}: ${e.message}`); send(res, 500, { message: 'fixture error' }); } }); return; }
    const rel = path.normalize(url.pathname).replace(/^([/\\.])+/, '');
    for (const base of [path.join(root, '.preview'), path.join(root, 'public'), path.join(root, 'app')]) {
      const file = path.join(base, rel);
      if (rel && TYPES[path.extname(rel)] && fs.existsSync(file)) { res.writeHead(200, { 'Content-Type': TYPES[path.extname(rel)] }); return fs.createReadStream(file).pipe(res); }
    }
    res.writeHead(200, { 'Content-Type': 'text/html' }); res.end(html());
  });
}
module.exports = { create };
if (require.main === module) create().listen(3001, () => console.log('Preview (TEST DATA) on http://localhost:3001 — set cookie fixture_role=STUDENT|TEACHER|ADMIN to view dashboards.'));
