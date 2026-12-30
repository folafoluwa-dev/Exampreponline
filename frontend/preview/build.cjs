/* Bundles the real app/ pages with esbuild so they can be exercised without Next.js. Not the production build. */
const fs = require('fs'), path = require('path');
const esbuild = require('esbuild');
const routes = require('./routes.cjs');
const root = path.join(__dirname, '..'), out = path.join(root, '.preview');
fs.mkdirSync(out, { recursive: true });
const list = routes();
const ids = new Map();
const imports = [];
const use = (f) => { if (!ids.has(f)) { ids.set(f, `M${ids.size}`); imports.push(`import ${ids.get(f)} from ${JSON.stringify(f)};`); } return ids.get(f); };
const table = list.map((r) => `{url:${JSON.stringify(r.url)},Page:${use(r.file)},layouts:[${r.layouts.map(use).join(',')}]}`);
const entry = `
import { Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { Providers } from '@/components/providers';
import NotFound from '@/app/not-found';
import { ParamsContext, usePathname } from 'next/navigation';
${imports.join('\n')}
const table = [${table.join(',\n')}];
function match(p) {
  for (const r of table) {
    const names = [];
    const re = new RegExp('^' + r.url.replace(/\\[(\\w+)\\]/g, (_, n) => { names.push(n); return '([^/]+)'; }) + '/?$');
    const m = p.match(re);
    if (m) return { r, params: Object.fromEntries(names.map((n, i) => [n, decodeURIComponent(m[i + 1])])) };
  }
}
function App() {
  const p = usePathname();
  const hit = match(p);
  if (!hit) return <NotFound />;
  let node = <hit.r.Page key={p} />;
  for (const Layout of [...hit.r.layouts].reverse()) node = <Layout>{node}</Layout>;
  return <ParamsContext.Provider value={hit.params}>{node}</ParamsContext.Provider>;
}
createRoot(document.getElementById('root')).render(<Providers><Suspense fallback={null}><App /></Suspense></Providers>);
`;
fs.writeFileSync(path.join(out, 'entry.jsx'), entry);
esbuild.buildSync({
  entryPoints: [path.join(out, 'entry.jsx')], bundle: true, outfile: path.join(out, 'bundle.js'), jsx: 'automatic', sourcemap: true, logLevel: 'warning',
  absWorkingDir: root, nodePaths: (process.env.NODE_PATH || '').split(path.delimiter).filter(Boolean),
  alias: { '@': root, 'next/link': path.join(__dirname, 'shims/link.tsx'), 'next/navigation': path.join(__dirname, 'shims/navigation.tsx') },
  define: { 'process.env.NODE_ENV': '"development"', 'process.env.NEXT_PUBLIC_API_URL': '"/api/v1"', 'process.env.NEXT_PUBLIC_CSRF_HEADER': '"X-CSRF-Token"', 'process.env.NEXT_PUBLIC_CONTACT_EMAIL': '""', 'process.env.NEXT_PUBLIC_CONTACT_PHONE': '""', 'process.env.NEXT_PUBLIC_CONTACT_ADDRESS': '""' },
});
fs.copyFileSync(path.join(root, 'app/globals.css'), path.join(out, 'style.css'));
console.log(`Preview built: ${list.length} routes.`);
