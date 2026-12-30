/* Statically lists every API call in the source, using the TypeScript parser. */
const fs = require('fs'), path = require('path'), ts = require('typescript');
const root = path.join(__dirname, '..');
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : /\.tsx?$/.test(e.name) ? [path.join(d, e.name)] : []));
const files = ['app', 'components', 'lib'].flatMap((d) => walk(path.join(root, d)));

function parse(file) {
  const sf = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const consts = {}, calls = [], unresolved = [], imports = [];
  /* Returns every string a path expression can take; unknown parts become ":x". */
  function values(n) {
    if (!n) return [];
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) return [n.text];
    if (ts.isTemplateExpression(n)) return n.templateSpans.reduce((acc, s) => {
      const inner = values(s.expression); const opts = inner.length ? inner : [':x'];
      return acc.flatMap((a) => opts.map((o) => a + o + s.literal.text));
    }, [n.head.text]);
    if (ts.isConditionalExpression(n)) return [...values(n.whenTrue), ...values(n.whenFalse)];
    if (ts.isBinaryExpression(n) && n.operatorToken.kind === ts.SyntaxKind.PlusToken) return values(n.left).flatMap((a) => (values(n.right).length ? values(n.right) : [':x']).map((b) => a + b));
    if (ts.isIdentifier(n) && consts[n.text]) return values(consts[n.text]);
    if (ts.isParenthesizedExpression(n)) return values(n.expression);
    if (ts.isArrowFunction(n) && !ts.isBlock(n.body)) return values(n.body);
    return [];
  }
  const prop = (obj, name) => obj && ts.isObjectLiteralExpression(obj) ? obj.properties.find((p) => p.name && p.name.getText() === name)?.initializer : undefined;
  const add = (node, method, expr, body) => {
    const keys = body && ts.isObjectLiteralExpression(body) ? body.properties.filter((p) => p.name).map((p) => p.name.getText()) : null;
    const spread = !!keys && body.properties.some((p) => ts.isSpreadAssignment(p));
    const v = values(expr);
    const line = sf.getLineAndCharacterOfPosition(node.getStart()).line + 1;
    if (!v.length || !v.every((x) => x.startsWith('/'))) { unresolved.push(`${path.relative(root, file)}:${line} ${method} ${expr?.getText() ?? ''}`); return; }
    const group = `${file}:${node.getStart()}`;
    // Method and path may both depend on the same condition; the audit pairs them per call site.
    for (const p of v) for (const m of method.split('|')) calls.push({ method: m, path: p.split('?')[0], file: path.relative(root, file), line, group, keys, spread });
  };
  (function visit(n) {
    if (ts.isImportDeclaration(n)) imports.push(n.moduleSpecifier.text);
    if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name) && n.initializer && (ts.isStringLiteral(n.initializer) || ts.isTemplateExpression(n.initializer) || ts.isConditionalExpression(n.initializer))) consts[n.name.text] = n.initializer;
    if (ts.isCallExpression(n) && ts.isIdentifier(n.expression)) {
      const name = n.expression.text, [a, b] = n.arguments;
      if (name === 'api') { const m = prop(b, 'method'); add(n, m ? values(m).join('|') || 'GET' : 'GET', a, prop(b, 'body')); }
      if (name === 'send' && path.basename(file) === 'api.ts' && a && ts.isStringLiteral(a)) add(n, prop(b, 'method')?.text || 'GET', a);
      if (name === 'useApi' && a && a.kind !== ts.SyntaxKind.NullKeyword) add(n, 'GET', ts.isConditionalExpression(a) && a.whenFalse.kind === ts.SyntaxKind.NullKeyword ? a.whenTrue : a);
      if (name === 'openProtectedFile') add(n, 'GET', a);
    }
    if ((ts.isJsxSelfClosingElement(n) || ts.isJsxOpeningElement(n)) && n.tagName.getText() === 'Resource') {
      const at = {};
      n.attributes.properties.forEach((p) => { if (p.name) at[p.name.getText()] = p.initializer && ts.isJsxExpression(p.initializer) ? p.initializer.expression : p.initializer; });
      if (at.list) add(n, 'GET', at.list);
      if (at.createPath) add(n, 'POST', at.createPath);
      if (at.updatePath) add(n, 'PATCH', at.updatePath);
      if (at.fetchOne) add(n, 'GET', at.fetchOne);
      if (at.remove) add(n, 'DELETE', prop(at.remove, 'path'));
    }
    ts.forEachChild(n, visit);
  })(sf);
  return { calls, unresolved, imports };
}
module.exports = { root, files, parse };
