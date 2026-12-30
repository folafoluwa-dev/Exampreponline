/* Unit checks for the pure helpers. */
const assert = require('assert'), path = require('path');
const esbuild = require('esbuild');
const load = (file) => {
  const code = esbuild.buildSync({ entryPoints: [path.join(__dirname, '..', file)], bundle: true, write: false, format: 'cjs', platform: 'node' }).outputFiles[0].text;
  const m = { exports: {} }; new Function('module', 'exports', code)(m, m.exports); return m.exports;
};
const csv = load('lib/csv.ts'), f = load('lib/format.ts');
const head = 'subjectId,stem,optionA,optionB,correct';
assert.deepStrictEqual(csv.parseCsv('a,"b,""c""\nd"\r\n1,2'), [['a', 'b,"c"\nd'], ['1', '2']]);
assert.strictEqual(csv.parseImport('x.csv', `${head}\ns,Q,a,b,B`).errors.length, 0);
assert(csv.parseImport('x.csv', 'stem\nQ').errors[0].includes('Missing column'));
assert(csv.parseImport('x.json', '{').errors[0].includes('not valid JSON'));
assert.strictEqual(f.safeNext('//evil.example'), null);
assert.strictEqual(f.safeNext('https://evil.example'), null);
assert.strictEqual(f.safeNext('/student/results'), '/student/results');
assert.strictEqual(f.safeUrl('javascript:alert(1)'), null);
assert.deepStrictEqual(f.asList({ items: [1] }), [1]);
assert.strictEqual(f.money(null), '—');
assert.strictEqual(f.duration(3661), '1:01:01');
console.log('Unit checks passed.');
