'use client';
import { Badge, PageHeader } from '@/components/ui';
import { Resource } from '@/components/resource';
import { Field } from '@/components/form';
const cat: Field[] = [{ name: 'name', label: 'Name', required: true }, { name: 'slug', label: 'Slug' }, { name: 'description', label: 'Description', type: 'textarea', nullable: true }, { name: 'isActive', label: 'Active', type: 'checkbox', default: true }];
const tag: Field[] = [{ name: 'name', label: 'Name', required: true }, { name: 'slug', label: 'Slug' }];
export default function Categories() {
  return (
    <div className="stack">
      <PageHeader title="Blog categories and tags" crumbs={[['Blog', '/admin/blog'], ['Categories']]} />
      <Resource list="/admin/blog/categories" paged={false} noun="Category" createPath="/admin/blog/categories" createFields={cat} updatePath={(r: any) => `/admin/blog/categories/${r.id}`}
        columns={[{ header: 'Name', cell: (r: any) => <strong>{r.name}</strong> }, { header: 'Slug', cell: (r: any) => r.slug }, { header: 'Status', cell: (r: any) => <Badge value={r.isActive === false ? 'Inactive' : 'Active'} tone={r.isActive === false ? 'warn' : 'ok'} /> }]}
        remove={{ label: 'Delete', confirm: 'Delete this category? Articles in it may lose their category.', path: (r: any) => `/admin/blog/categories/${r.id}` }} />
      <h2>Tags</h2>
      <Resource list="/admin/blog/tags" paged={false} noun="Tag" createPath="/admin/blog/tags" createFields={tag} updatePath={(r: any) => `/admin/blog/tags/${r.id}`}
        columns={[{ header: 'Name', cell: (r: any) => <strong>{r.name}</strong> }, { header: 'Slug', cell: (r: any) => r.slug }, { header: 'Articles', cell: (r: any) => r._count?.posts ?? '—' }]}
        remove={{ label: 'Delete', confirm: 'Delete this tag?', path: (r: any) => `/admin/blog/tags/${r.id}` }} />
    </div>
  );
}
