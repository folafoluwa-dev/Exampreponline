'use client';
import { useState } from 'react';
import Link from 'next/link';
import { PageBand } from '@/components/shell';
import { Async, Empty, Pagination } from '@/components/ui';
import { Filters } from '@/components/form';
import { Cover } from '@/components/content';
import { useApi } from '@/lib/hooks';
import { asList, fmtDate } from '@/lib/format';
export default function Blog() {
  const [f, setF] = useState<any>({ page: 1 });
  const q = useApi('/blog', { ...f, limit: 9 });
  const cats = useApi('/admin/blog/categories/public');
  return (
    <>
      <PageBand eyebrow="Blog" title="Articles and updates" text="Study advice and platform news." />
      <div className="wrap page-body stack">
        <Filters values={f} onChange={setF} fields={[{ name: 'search', label: 'Search articles' }, { name: 'category', label: 'Category', options: asList(cats.data).map((c) => [c.slug, c.name]) }, { name: 'tag', label: 'Tag' }, { name: 'sort', label: 'Sort', options: [['RECENT', 'Newest'], ['POPULAR', 'Popular']] }]} />
        <Async q={q} isEmpty={(d: any) => !asList(d).length} empty={<Empty title="No articles found" text="Published articles will appear here." />}>
          {(d: any) => (<><div className="grid">{asList(d).map((p) => (
            <Link key={p.id} href={`/blog/${p.slug}`} className="card"><Cover post={p} /><p className="muted">{fmtDate(p.publishedAt)}{p.category ? ` · ${p.category.name}` : ''}</p><h3>{p.title}</h3><p>{p.excerpt}</p></Link>
          ))}</div><Pagination meta={d.meta} page={f.page} onPage={(page: number) => setF({ ...f, page })} /></>)}
        </Async>
      </div>
    </>
  );
}
