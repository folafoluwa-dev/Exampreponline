'use client';
import { useState } from 'react';
import { api } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { asList, label, money } from '@/lib/format';
import { useTaxonomy } from '@/lib/taxonomy';
import { ActionButton, Alert, Async, Badge, Button, Card, Modal, PageHeader, Pagination, RecordView, Table } from '@/components/ui';
import { Filters } from '@/components/form';
import { teacherOf } from '@/components/catalog';
function Detail({ lesson }: any) {
  const reviews = useApi(`/lessons/${lesson.id}/reviews`, { page: 1, limit: 30 });
  return (
    <div className="stack">
      <RecordView record={lesson} omit={['id']} />
      <h3>Published reviews</h3>
      <Alert>Only published reviews can be listed, so a hidden review cannot be restored from here.</Alert>
      <Async q={reviews} isEmpty={(d: any) => !asList(d).length} empty={<p className="muted">None.</p>}>
        {(d: any) => <ul className="list">{asList(d).map((r) => <li key={r.id}><div className="grow"><strong>{r.rating} / 5</strong><small>{r.comment}</small></div><ActionButton variant="danger" confirm="Hide this review from the public?" reason="Moderation notes" run={(notes: string) => api(`/admin/lessons/${lesson.id}/reviews/${r.id}`, { method: 'PATCH', body: { isPublished: false, notes } })} success="Review hidden." onDone={reviews.reload}>Hide</ActionButton></li>)}</ul>}
      </Async>
    </div>
  );
}
export default function Lessons() {
  const [f, setF] = useState<any>({ page: 1 });
  const tax = useTaxonomy(true);
  const q = useApi('/admin/lessons', { ...f, limit: 15 });
  const [open, setOpen] = useState<any>(null);
  const set = (l: any, status: string) => () => api(`/admin/lessons/${l.id}/status`, { method: 'PATCH', body: { status } });
  return (
    <>
      <PageHeader title="Lessons" />
      <Card>
        <div className="toolbar"><Filters values={f} onChange={setF} fields={[{ name: 'search', label: 'Search' }, { name: 'status', label: 'Status', options: ['DRAFT', 'PUBLISHED', 'ARCHIVED'].map((s) => [s, label(s)]) }, { name: 'subjectId', label: 'Subject', options: tax.subjectOptions }]} /></div>
        <Async q={q}>
          {(d: any) => (<>
            <Table rows={asList(d)} columns={[{ header: 'Title', cell: (l: any) => <strong>{l.title}</strong> }, { header: 'Teacher', cell: (l: any) => teacherOf(l).name || teacherOf(l).id || '—' }, { header: 'Price', cell: (l: any) => money(l.price, l.currency) }, { header: 'Status', cell: (l: any) => <Badge value={l.status} /> },
              { header: 'Actions', cell: (l: any) => <div className="row tight"><Button size="sm" variant="secondary" onClick={() => setOpen(l)}>Inspect</Button>{['PUBLISHED', 'DRAFT', 'ARCHIVED'].filter((s) => s !== l.status).map((s) => <ActionButton key={s} variant={s === 'ARCHIVED' ? 'danger' : 'ghost'} confirm={`Set this lesson to ${label(s).toLowerCase()}?`} run={set(l, s)} success="Status updated." onDone={q.reload}>{s === 'PUBLISHED' ? 'Publish' : s === 'DRAFT' ? 'To draft' : 'Archive'}</ActionButton>)}</div> }]} />
            <Pagination meta={d.meta} page={f.page} onPage={(page: number) => setF({ ...f, page })} />
          </>)}
        </Async>
      </Card>
      {open ? <Modal wide title={open.title || 'Lesson'} onClose={() => setOpen(null)}><Detail lesson={open} /></Modal> : null}
    </>
  );
}
