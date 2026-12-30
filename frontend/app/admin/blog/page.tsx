'use client';
import { useState } from 'react';
import { api } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { asList, fmtDate, label } from '@/lib/format';
import { ActionButton, Badge, Button, Modal, PageHeader, useToast } from '@/components/ui';
import { Resource } from '@/components/resource';
import { Form, Field } from '@/components/form';
export default function BlogAdmin() {
  const cats = useApi('/admin/blog/categories');
  const tags = useApi('/admin/blog/tags');
  const [round, setRound] = useState(0);
  const [scheduling, setScheduling] = useState<any>(null);
  const toast = useToast();
  const fields: Field[] = [
    { name: 'title', label: 'Title', required: true, full: true }, { name: 'slug', label: 'Slug' }, { name: 'categoryId', label: 'Category', type: 'select', nullable: true, options: asList(cats.data).map((c) => [c.id, c.name]) },
    { name: 'excerpt', label: 'Excerpt', type: 'textarea', nullable: true }, { name: 'content', label: 'Body', type: 'textarea', required: true, rows: 12, hint: 'Plain text; start a line with ## for a heading.' },
    { name: 'tagIds', label: 'Tags', type: 'multi', options: asList(tags.data).map((t) => [t.id, t.name]) },
    { name: 'cover', label: 'Cover image', type: 'file', accept: 'image/png,image/jpeg,image/webp', full: true },
    { name: 'metaTitle', label: 'Meta title', nullable: true }, { name: 'metaDescription', label: 'Meta description', nullable: true },
  ];
  const toBody = async ({ cover, ...v }: any) => {
    if (cover) { const form = new FormData(); form.append('file', cover); v.coverMediaId = (await api('/media', { method: 'POST', form })).id; }
    return v;
  };
  const step = (r: any, path: string) => () => api(`/admin/blog/${r.id}/${path}`, { method: 'POST' });
  return (
    <>
      <PageHeader title="Blog" actions={<><Button variant="secondary" href="/admin/blog/categories">Categories and tags</Button><Button variant="secondary" href="/admin/blog/comments">Comments</Button></>} />
      <Resource key={round} list="/admin/blog" noun="Article" createPath="/admin/blog" createFields={fields} updatePath={(r: any) => `/admin/blog/${r.id}`} fetchOne={(r: any) => `/admin/blog/${r.id}`} toBody={toBody}
        initial={(r: any) => ({ ...r, tagIds: (r.tags || []).map((t: any) => t.tagId || t.tag?.id || t.id), categoryId: r.categoryId || r.category?.id })}
        filters={[{ name: 'search', label: 'Search' }, { name: 'status', label: 'Status', options: ['DRAFT', 'IN_REVIEW', 'SCHEDULED', 'PUBLISHED', 'ARCHIVED'].map((s) => [s, label(s)]) }]}
        columns={[{ header: 'Title', cell: (r: any) => <strong>{r.title}</strong> }, { header: 'Status', cell: (r: any) => <Badge value={r.status} /> }, { header: 'Updated', cell: (r: any) => fmtDate(r.updatedAt) }]}
        rowActions={(r: any, reload: any) => (<>
          {r.status !== 'PUBLISHED' && r.status !== 'ARCHIVED' ? <><ActionButton confirm="Publish this article now?" run={step(r, 'publish')} success="Published." onDone={reload}>Publish</ActionButton><Button size="sm" variant="ghost" onClick={() => setScheduling(r)}>Schedule</Button></> : null}
          {r.status === 'PUBLISHED' || r.status === 'SCHEDULED' ? <ActionButton confirm="Return this article to draft?" run={step(r, 'unpublish')} success="Unpublished." onDone={reload}>Unpublish</ActionButton> : null}
          {r.status === 'ARCHIVED' ? <ActionButton run={step(r, 'restore')} success="Restored to draft." onDone={reload}>Restore</ActionButton> : null}
        </>)}
        remove={{ label: 'Archive', confirm: 'Archive this article?', path: (r: any) => `/admin/blog/${r.id}`, when: (r: any) => r.status !== 'ARCHIVED' }} />
      {scheduling ? <Modal title="Schedule article" onClose={() => setScheduling(null)}><Form fields={[{ name: 'scheduledAt', label: 'Publish at', type: 'datetime', required: true, full: true }]} submitLabel="Schedule" onSubmit={(v: any) => { if (new Date(v.scheduledAt) <= new Date()) throw new Error('Choose a time in the future.'); return api(`/admin/blog/${scheduling.id}/schedule`, { method: 'POST', body: v }); }} onSuccess={() => { toast('Scheduled.'); setScheduling(null); setRound(round + 1); }} /></Modal> : null}
    </>
  );
}
