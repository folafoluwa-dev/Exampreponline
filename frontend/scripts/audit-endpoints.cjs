/* Fails if the source calls a method + path that the API reference does not document. */
const { files, parse } = require('./collect-calls.cjs');
const { load, fields } = require('../preview/contract.cjs');
const docs = load();
const matches = (c) => docs.some((e) => {
  const a = e.path.split('/'), b = c.path.split('/');
  // A ":x" in the source may stand for an id or for a documented action segment.
  return e.method === c.method && a.length === b.length && a.every((s, i) => s.startsWith(':') || b[i] === s || b[i] === ':x');
});
const all = files.map(parse);
const calls = all.flatMap((r) => r.calls), unresolved = all.flatMap((r) => r.unresolved);
// Within one call site, a method or path is valid if it forms a documented pair with some alternative.
const bad = calls.filter((c) => {
  if (matches(c)) return false;
  const same = calls.filter((o) => o.group === c.group);
  return !(same.some((o) => o.method === c.method && matches(o)) && same.some((o) => o.path === c.path && matches(o)));
});
// Request bodies written as object literals must use only documented fields.
for (const c of calls.filter((x) => x.keys)) {
  const found = docs.filter((d) => d.method === c.method && d.path.split('/').length === c.path.split('/').length && d.path.split('/').every((s, i) => s.startsWith(':') || c.path.split('/')[i] === s || c.path.split('/')[i] === ':x'));
  const literal = found.filter((d) => d.path === c.path);
  const specs = (literal.length ? literal : found).map((d) => fields(d.body));
  const spec = specs.flat();
  if (!spec.length) continue;
  for (const k of c.keys) if (!spec.some((f) => f.name === k)) { console.log(`UNDOCUMENTED FIELD: ${c.method} ${c.path} "${k}" (${c.file}:${c.line})`); process.exitCode = 1; }
  if (!c.spread) for (const f of specs[0]) if (f.required && specs.every((x) => x.some((y) => y.name === f.name && y.required)) && !c.keys.includes(f.name)) { console.log(`MISSING REQUIRED: ${c.method} ${c.path} "${f.name}" (${c.file}:${c.line})`); process.exitCode = 1; }
}
console.log(`${calls.length} call sites checked against ${docs.length} documented endpoints.`);
if (unresolved.length) console.log('Built from variables (covered by runtime tests, check by eye):\n  ' + unresolved.join('\n  '));
if (bad.length) { console.log('UNDOCUMENTED:\n  ' + bad.map((c) => `${c.method} ${c.path}  (${c.file}:${c.line})`).join('\n  ')); process.exitCode = 1; } else console.log('No undocumented calls found.');
