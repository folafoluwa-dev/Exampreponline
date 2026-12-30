const ts = require('typescript');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const configFile = ts.readConfigFile(path.join(root, 'tsconfig.json'), ts.sys.readFile);
if (configFile.error) throw new Error(ts.flattenDiagnosticMessageText(configFile.error.messageText, '\n'));
const config = ts.parseJsonConfigFileContent(configFile.config, ts.sys, root);
const program = ts.createProgram(config.fileNames, config.options);
const checker = program.getTypeChecker();
const lines = [
  '# ExamPrepOnline API reference', '',
  'This reference describes the routes declared by the NestJS controllers. The default base URL is \`http://localhost:3000/api/v1\`. The port and prefix can be configured in the application environment.', '',
  'Send JSON with \`Content-Type: application/json\` unless an endpoint specifies multipart form data. Replace example IDs and values with real values from your environment. Examples are illustrative. Response shapes are inferred from TypeScript and may omit deeper nested fields. Dates are serialized as ISO 8601 strings.', '',
  'The running Swagger UI is available at \`/api/docs\`. Routes marked with authentication decorators require an authenticated session. Login uses cookies; consult the running Swagger UI for the applicable request headers.', '',
  '## Routes', '',
];
const fence = String.fromCharCode(96);
const normalize = (s) => s.split('/').filter(Boolean).join('/');
function decorators(node) { return ts.canHaveDecorators(node) ? ts.getDecorators(node) || [] : []; }
function decName(d) {
  const e = d.expression;
  return ts.isCallExpression(e) ? e.expression.getText().split('.').pop() : e.getText();
}
function args(d) { return ts.isCallExpression(d.expression) ? d.expression.arguments : []; }
function literal(n) {
  if (!n) return '';
  if (ts.isStringLiteralLike(n)) return n.text;
  return '';
}
function findDec(node, name) { return decorators(node).find((d) => decName(d) === name); }
function propName(p) { return p.getName().replace(/^['"]|['"]$/g, ''); }
function simplify(t) {
  return checker.typeToString(t, undefined, ts.TypeFormatFlags.NoTruncation).replace(/import\("[^"]+"\)\./g, '').slice(0, 180);
}
function shape(t, depth = 0, seen = new Set()) {
  if (!t) return 'unknown';
  if (t.flags & ts.TypeFlags.Any) return 'unknown';
  if (t.flags & ts.TypeFlags.Unknown) return 'unknown';
  const name = simplify(t);
  if (name === 'Date') return 'string (ISO 8601)';
  if (/^(Decimal|Prisma\.Decimal|DecimalJsLike)$/.test(name)) return 'string | number (decimal)';
  if (name === 'Buffer') return 'binary';
  if (t.isUnion()) {
    const parts = t.types.filter((x) => !(x.flags & ts.TypeFlags.Undefined));
    if (parts.length > 5) return parts.map(simplify).join(' | ').slice(0, 180);
    return parts.map((x) => shape(x, depth, seen)).join(' | ') || 'undefined';
  }
  if (t.flags & ts.TypeFlags.StringLike) return t.isStringLiteral() ? JSON.stringify(t.value) : 'string';
  if (t.flags & ts.TypeFlags.NumberLike) return t.isNumberLiteral() ? String(t.value) : 'number';
  if (t.flags & ts.TypeFlags.BooleanLike) return 'boolean';
  if (t.flags & ts.TypeFlags.BigIntLike) return 'string (bigint)';
  if (t.flags & ts.TypeFlags.Null) return 'null';
  if (t.flags & ts.TypeFlags.Void) return 'void';
  if (checker.isArrayType(t) || checker.isTupleType(t)) {
    const elements = checker.getTypeArguments(t);
    return 'Array<' + shape(elements[0], depth + 1, seen) + '>';
  }
  if (depth >= 3 || seen.has(t)) return name.length < 90 ? name : 'object';
  const props = checker.getPropertiesOfType(t).filter((p) => {
    const d = p.valueDeclaration || p.declarations?.[0];
    return (!d || (!ts.isMethodDeclaration(d) && !ts.isMethodSignature(d))) && !propName(p).startsWith('_');
  });
  if (!props.length || props.length > 45) return name.length < 90 ? name : 'object';
  const next = new Set(seen); next.add(t);
  const indent = '  '.repeat(depth + 1);
  const fields = props.map((p) => {
    const d = p.valueDeclaration || p.declarations?.[0] || program.getSourceFiles()[0];
    const pt = checker.getTypeOfSymbolAtLocation(p, d);
    return indent + propName(p) + ((p.flags & ts.SymbolFlags.Optional) ? '?' : '') + ': ' + shape(pt, depth + 1, next) + ';';
  });
  return '{\n' + fields.join('\n') + '\n' + '  '.repeat(depth) + '}';
}
function sample(t, name, depth = 0) {
  if (depth > 3) return {};
  if (t.isUnion()) {
    const v = t.types.find((x) => !(x.flags & (ts.TypeFlags.Undefined | ts.TypeFlags.Null)));
    return v ? sample(v, name, depth) : null;
  }
  if (t.isStringLiteral() || t.isNumberLiteral()) return t.value;
  if (t.flags & ts.TypeFlags.BooleanLike) return true;
  if (t.flags & ts.TypeFlags.NumberLike) return 1;
  if (t.flags & ts.TypeFlags.StringLike) {
    if (/email/i.test(name)) return 'student@example.com';
    if (/password/i.test(name)) return 'ExamplePassword123!';
    if (/token/i.test(name)) return 'example-token';
    if (/id$/i.test(name)) return '00000000-0000-4000-8000-000000000001';
    if (/date|At$|start|end/i.test(name)) return '2026-01-15T10:00:00.000Z';
    return 'example';
  }
  if (checker.isArrayType(t)) return [];
  if (t.flags & ts.TypeFlags.Object) {
    const obj = {};
    for (const p of checker.getPropertiesOfType(t)) {
      const d = p.valueDeclaration || p.declarations?.[0];
      if (!d || (p.flags & ts.SymbolFlags.Optional) || ts.isMethodDeclaration(d) || ts.isMethodSignature(d)) continue;
      obj[propName(p)] = sample(checker.getTypeOfSymbolAtLocation(p, d), propName(p), depth + 1);
    }
    return obj;
  }
  return null;
}
function fields(t) {
  return checker.getPropertiesOfType(t).map((p) => {
    const d = p.valueDeclaration || p.declarations?.[0];
    if (!d || ts.isMethodDeclaration(d) || ts.isMethodSignature(d)) return null;
    return '- \`' + propName(p) + '\`' + ((p.flags & ts.SymbolFlags.Optional) ? ' (optional)' : ' (required)') + ' — \`' + simplify(checker.getTypeOfSymbolAtLocation(p, d)).replace(/\|/g, '\\|') + '\`';
  }).filter(Boolean);
}
const routes = [];
for (const sf of program.getSourceFiles()) {
  if (!sf.fileName.endsWith('.controller.ts') || sf.isDeclarationFile) continue;
  for (const cls of sf.statements.filter(ts.isClassDeclaration)) {
    const controller = findDec(cls, 'Controller');
    if (!controller) continue;
    const base = literal(args(controller)[0]);
    for (const method of cls.members.filter(ts.isMethodDeclaration)) {
      const verb = decorators(method).find((d) => ['Get','Post','Put','Patch','Delete','All','Options','Head'].includes(decName(d)));
      if (!verb) continue;
      const http = decName(verb).toUpperCase();
      const route = '/api/v1/' + normalize(base + '/' + literal(args(verb)[0]));
      const operation = findDec(method, 'ApiOperation');
      const opText = operation ? args(operation)[0]?.getText() || '' : '';
      const summary = opText.match(/summary\s*:\s*(['"])(.*?)\1/)?.[2] || String(method.name.getText()).replace(/([a-z])([A-Z])/g, '$1 $2');
      const segments = route.split('/').slice(3);
      const group = segments[0] === 'admin' ? segments.slice(0, 2).join('/') : segments[0];
      routes.push({sf, cls, method, http, route, summary, base: group || 'root'});
    }
  }
}
routes.sort((a,b) => a.base.localeCompare(b.base) || a.route.localeCompare(b.route) || a.http.localeCompare(b.http));
const groups = [...new Set(routes.map((r) => r.base))];
const indexAt = lines.indexOf('## Routes');
lines.splice(indexAt, 0, '## Quick start', '',
  'For example, send a POST request to ' + fence + '/api/v1/auth/login' + fence + ' with JSON containing ' + fence + 'email' + fence + ' and ' + fence + 'password' + fence + '. A successful response includes the user, a CSRF token and session expiry timestamps. The server also sets authentication cookies.', '',
  'For browser requests using cookies, include credentials. For state-changing requests, follow the CSRF header instructions in Swagger.', '',
  '## Sections', '', ...groups.map((g) => '- ' + g), '');
let last = null;
for (const r of routes) {
  if (r.base !== last) {
    last = r.base;
    lines.push('### ' + (last || 'root'), '');
  }
  const label = r.summary.replace(/\.$/, '');
  const description = label.split(' ').length < 3
    ? label.charAt(0).toUpperCase() + label.slice(1) + ' � ' + r.base.replace(/[-/]/g, ' ')
    : label;
  lines.push('#### ' + r.http + ' ' + r.route, '', description + '.', '');
  lines.push('Source: \`' + path.relative(root, r.sf.fileName).replace(/\\/g, '/') + '\` · \`' + r.method.name.getText() + '\`', '');
  const authNames = [...decorators(r.cls), ...decorators(r.method)].map((d) => d.getText()).join(' ');
  if (/JwtAuthGuard|ApiBearerAuth|ApiCookieAuth|RolesGuard|PermissionsGuard|ApiAuth\(/.test(authNames)) lines.push('Authentication: required by the route declarations.', '');
  const status = findDec(r.method, 'HttpCode');
  const code = status ? args(status)[0]?.getText().split('.').pop() : (r.http === 'POST' ? '201' : '200');
  const codes = { OK:200, CREATED:201, ACCEPTED:202, NO_CONTENT:204 };
  lines.push('Success status: \`' + (codes[code] || code) + '\`.', '');
  for (const p of r.method.parameters) {
    const ds = decorators(p);
    const d = ds.find((x) => ['Body','Query','Param','UploadedFile','UploadedFiles'].includes(decName(x)));
    if (!d) continue;
    const kind = decName(d);
    const key = literal(args(d)[0]);
    const t = checker.getTypeAtLocation(p);
    if (kind === 'UploadedFile' || kind === 'UploadedFiles') {
      lines.push('Upload: multipart form data, field \`' + (key || 'file') + '\`.', '');
      continue;
    }
    lines.push('**' + (kind === 'Body' ? 'Request body' : kind === 'Query' ? 'Query parameters' : 'Path parameters') + '**' + (key ? ' — \`' + key + '\`' : ''), '');
    const f = key ? [] : fields(t);
    if (f.length && f.length < 80) lines.push(...f, '');
    else lines.push('\`' + (key || p.name.getText()) + ': ' + simplify(t) + '\`', '');
    if (kind === 'Body') {
      const value = key ? { [key]: sample(t, key) } : sample(t, p.name.getText());
      lines.push('Example body', '', fence.repeat(3) + 'json', JSON.stringify(value, null, 2), fence.repeat(3), '');
    }
  }
  const sig = checker.getSignatureFromDeclaration(r.method);
  let result = sig && checker.getReturnTypeOfSignature(sig);
  if (result) result = checker.getAwaitedType(result) || result;
  lines.push('**Response type**', '', fence.repeat(3) + 'ts', shape(result), fence.repeat(3), '');
}
const out = path.join(root, 'README-API.md');
fs.writeFileSync(out, lines.join('\n').replace(/\\\x60/g, '\x60') + '\n');
process.stdout.write('Wrote ' + routes.length + ' routes to ' + out + '\n');
