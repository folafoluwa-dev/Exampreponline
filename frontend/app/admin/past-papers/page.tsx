'use client';
import { useState } from 'react';
import { api, openProtectedFile } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { asList, fmtDate, label, pick } from '@/lib/format';
import { useTaxonomy } from '@/lib/taxonomy';
import { ActionButton, Async, Badge, Button, Card, Empty, Modal, PageHeader, RecordView, Table, Unavailable, useToast } from '@/components/ui';
import { Filters, Form } from '@/components/form';
function Scan({ id }: { id: string }) {
  const q = useApi(`/admin/scans/${id}`);
  const jobs = useApi(`/admin/extractions/scans/${id}`);
  const [page, setPage] = useState(1);
  const toast = useToast();
  return (
    <div className="stack">
      <Async q={q}>{(s: any) => <RecordView record={s} omit={['pages', 'extractionJobs']} />}</Async>
      <div className="row"><label>Page <input type="number" min={1} value={page} onChange={(e) => setPage(Math.max(1, Number(e.target.value)))} style={{ width: 90 }} /></label>
        <Button variant="secondary" size="sm" onClick={() => openProtectedFile(`/admin/scans/${id}/pages/${page}`).catch((e) => toast(e.message, 'bad'))}>Download page</Button>
        <ActionButton variant="primary" confirm="Queue page-by-page AI extraction for this source?" run={() => api(`/admin/extractions/scans/${id}/start`, { method: 'POST' })} success="Extraction queued." onDone={jobs.reload}>Start extraction</ActionButton></div>
      {jobs.data ? <><h3>Extraction status</h3><RecordView record={Array.isArray(jobs.data) ? { jobs: jobs.data.map((j: any) => `${label(j.status)} (${fmtDate(j.createdAt)})`) } : jobs.data} /></> : null}
    </div>
  );
}
export default function PastPapers() {
  const tax = useTaxonomy(true);
  const [f, setF] = useState<any>({});
  const q = useApi('/admin/scans', { examinationTypeId: f.examinationTypeId, subjectId: f.subjectId });
  const [modal, setModal] = useState<any>(null);
  const [auth, setAuth] = useState<any>(null);
  const toast = useToast();
  return (
    <div className="stack">
      <PageHeader title="Past papers" subtitle="Licensed source documents used to build past questions." actions={<><Button variant="secondary" onClick={() => setModal({ kind: 'auth' })}>1. Record authorisation</Button><Button onClick={() => setModal({ kind: 'upload' })}>2. Upload source</Button></>} />
      <Card>
        <div className="toolbar"><Filters values={f} onChange={setF} fields={[{ name: 'examinationTypeId', label: 'Examination', options: tax.typeOptions }, { name: 'subjectId', label: 'Subject', options: tax.subjectOptions }, { name: 'year', label: 'Year', type: 'number' }]} /></div>
        <Async q={q}>{(d: any) => <Table rows={asList(d).filter((r) => !f.year || String(r.year) === String(f.year))} empty={<Empty title="No source documents" />} columns={[
          { header: 'Title', cell: (r: any) => <strong>{r.title}</strong> }, { header: 'Examination', cell: (r: any) => pick(r, 'examinationType.name') || tax.typeName(r.examinationTypeId) }, { header: 'Subject', cell: (r: any) => pick(r, 'subject.name') || tax.subjectName(r.subjectId) }, { header: 'Year', cell: (r: any) => r.year || '—' }, { header: 'Status', cell: (r: any) => (r.status ? <Badge value={r.status} /> : '—') },
          { header: 'Open', cell: (r: any) => <Button size="sm" variant="secondary" onClick={() => setModal({ kind: 'view', id: r.id })}>Details</Button> },
        ]} />}</Async>
      </Card>
      <Unavailable title="Published paper records cannot be managed separately" reason="Only source uploads are exposed. Creating, editing and publishing past-paper records is not yet supported." needs={['GET/POST/PATCH /admin/past-papers', 'POST /admin/past-papers/:id/publish']} />
      {modal?.kind === 'view' ? <Modal wide title="Source document" onClose={() => setModal(null)}><Scan id={modal.id} /></Modal> : null}
      {modal?.kind === 'auth' ? (
        <Modal wide title="Record a content authorisation" onClose={() => setModal(null)}>
          <Form fields={[{ name: 'name', label: 'Source name', required: true }, { name: 'rightsHolder', label: 'Rights holder', required: true }, { name: 'publisher', label: 'Publisher' }, { name: 'sourceUrl', label: 'Source URL', type: 'url' }, { name: 'licenseStatus', label: 'Licence status', required: true, hint: 'Enter a value accepted by the server (see Swagger).' }, { name: 'licenseReference', label: 'Licence reference' }, { name: 'permissionExpiresAt', label: 'Permission expires', type: 'datetime' }, { name: 'permissionNotes', label: 'Permission notes', type: 'textarea', required: true }]}
            submitLabel="Record attestation" onSubmit={(v: any) => api('/admin/scans/authorizations', { method: 'POST', body: v })} onSuccess={(r: any) => { setAuth(r); toast('Authorisation recorded.'); setModal({ kind: 'upload' }); }} />
        </Modal>
      ) : null}
      {modal?.kind === 'upload' ? (
        <Modal wide title="Upload a source document" onClose={() => setModal(null)}>
          <Form fields={[{ name: 'title', label: 'Title', required: true, full: true }, { name: 'examinationTypeId', label: 'Examination', type: 'select', required: true, options: tax.typeOptions }, { name: 'subjectId', label: 'Subject', type: 'select', required: true, options: tax.subjectOptions }, { name: 'year', label: 'Year', type: 'number', required: true, min: 1970 }, { name: 'sourceAuthorizationId', label: 'Authorisation ID', required: true, default: auth?.id }, { name: 'description', label: 'Description', type: 'textarea' }, { name: 'file', label: 'PDF, JPG or PNG', type: 'file', accept: '.pdf,image/png,image/jpeg', required: true, full: true }]}
            submitLabel="Upload" onSubmit={(v: any) => { const form = new FormData(); Object.entries(v).forEach(([k, x]: any) => form.append(k, x)); return api('/admin/scans', { method: 'POST', form }); }} onSuccess={() => { toast('Source uploaded.'); setModal(null); q.reload(); }} />
        </Modal>
      ) : null}
    </div>
  );
}
