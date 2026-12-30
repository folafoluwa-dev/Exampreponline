'use client';
import { useState } from 'react';
import { api, openProtectedFile } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { asList, fmtDate, fullName, label, pick } from '@/lib/format';
import { useTaxonomy } from '@/lib/taxonomy';
import { ActionButton, Async, Badge, Button, Card, Modal, PageHeader, Pagination, RecordView, Table, useToast } from '@/components/ui';
import { Filters } from '@/components/form';
const status = (t: any) => pick(t, 'verificationStatus', 'verification.status', 'status') || (t.verifiedAt ? 'VERIFIED' : 'UNVERIFIED');
function Teacher({ id, onChange }: any) {
  const q = useApi(`/admin/teachers/${id}`);
  const toast = useToast();
  const review = (action: string) => (notes?: string) => api(`/admin/teachers/${id}/review`, { method: 'PATCH', body: { action, notes } });
  const done = () => { q.reload(); onChange(); };
  return (
    <Async q={q}>
      {(t: any) => (
        <div className="stack">
          <RecordView record={t} omit={['documents', 'id', 'userId']} />
          <h3>Documents</h3>
          {asList(t.documents).length ? <ul className="list">{asList(t.documents).map((d) => <li key={d.id}><div className="grow"><strong>{label(d.documentType || d.type)}</strong><small>{fmtDate(d.createdAt)}</small></div><Button size="sm" variant="secondary" onClick={() => openProtectedFile(`/admin/teachers/${id}/documents/${d.id}/file`).catch((e) => toast(e.message, 'bad'))}>Download</Button></li>)}</ul> : <p className="muted">No documents returned.</p>}
          <div className="row">
            <ActionButton run={review('UNDER_REVIEW')} success="Marked under review." onDone={done}>Start review</ActionButton>
            <ActionButton confirm="Ask the teacher for more information?" reason="What is needed" run={review('REQUEST_INFORMATION')} success="Information requested." onDone={done}>Request information</ActionButton>
            <ActionButton variant="primary" confirm="Approve this teacher? Their profile and lessons become public." reason="Notes" run={review('APPROVE')} success="Approved." onDone={done}>Approve</ActionButton>
            <ActionButton variant="danger" confirm="Reject this application?" reason="Reason" run={review('REJECT')} success="Rejected." onDone={done}>Reject</ActionButton>
          </div>
        </div>
      )}
    </Async>
  );
}
export default function Teachers() {
  const [f, setF] = useState<any>({ page: 1 });
  const tax = useTaxonomy(true);
  const q = useApi('/admin/teachers', { ...f, limit: 15 });
  const [open, setOpen] = useState('');
  return (
    <>
      <PageHeader title="Teachers" subtitle="Applications and verification." />
      <Card>
        <div className="toolbar"><Filters values={f} onChange={setF} fields={[{ name: 'verificationStatus', label: 'Verification status (exact value)' }, { name: 'subjectId', label: 'Subject', options: tax.subjectOptions }, { name: 'examinationTypeId', label: 'Examination', options: tax.typeOptions }]} /></div>
        <Async q={q}>
          {(d: any) => (<>
            <Table rows={asList(d)} columns={[{ header: 'Teacher', cell: (t: any) => <strong>{fullName(t.user ? { ...t.user, ...t } : t)}</strong> }, { header: 'Headline', cell: (t: any) => t.headline || '—' }, { header: 'Status', cell: (t: any) => <Badge value={status(t)} /> }, { header: 'Open', cell: (t: any) => <Button size="sm" variant="secondary" onClick={() => setOpen(t.id)}>Review</Button> }]} />
            <Pagination meta={d.meta} page={f.page} onPage={(page: number) => setF({ ...f, page })} />
          </>)}
        </Async>
      </Card>
      {open ? <Modal wide title="Teacher application" onClose={() => setOpen('')}><Teacher id={open} onChange={q.reload} /></Modal> : null}
    </>
  );
}
