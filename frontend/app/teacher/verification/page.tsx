'use client';
import { api, openProtectedFile } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { asList, fmtDate, label, pick } from '@/lib/format';
import { ActionButton, Alert, Async, Badge, Button, Card, Empty, PageHeader } from '@/components/ui';
import { Form } from '@/components/form';
import { statusOf, useMe } from '@/components/teacher';
export default function Verification() {
  const me = useMe();
  const docs = useApi('/teachers/me/documents');
  const status = statusOf(me.data);
  const notes = pick(me.data, 'verificationNotes', 'reviewNotes', 'rejectionReason', 'verification.notes');
  if (me.error?.status === 404) return (<><PageHeader title="Verification" /><Card><Empty title="Create your profile first" action={<Button href="/teacher/profile">Create profile</Button>} /></Card></>);
  return (
    <div className="stack">
      <PageHeader title="Verification" subtitle="Your profile and lessons become public only after approval." actions={status ? <Badge value={status} /> : null} />
      {notes ? <Alert tone="warn">Reviewer notes: {notes}</Alert> : null}
      <Card title="Requirements"><ol><li>Your legal name, identity document type and issuing country.</li><li>Uploaded copies of your identity document and teaching qualifications.</li><li>A completed public profile.</li></ol></Card>
      <div className="grid-2">
        <Card title="1. Supporting documents">
          <Async q={docs} isEmpty={(d: any) => !asList(d).length} empty={<Empty title="No documents uploaded" />}>
            {(d: any) => <ul className="list">{asList(d).map((x) => (
              <li key={x.id}><div className="grow"><strong>{label(x.documentType || x.type)}</strong><small>{pick(x, 'originalName', 'fileName', 'media.originalName') || ''} {fmtDate(x.createdAt || x.uploadedAt)}</small></div>
                <ActionButton run={() => openProtectedFile(`/teachers/me/documents/${x.id}/file`)} success="Download started.">Download</ActionButton>
                <ActionButton variant="danger" confirm="Remove this document?" run={() => api(`/teachers/me/documents/${x.id}`, { method: 'DELETE' })} success="Document removed." onDone={docs.reload}>Remove</ActionButton></li>
            ))}</ul>}
          </Async>
          <Form fields={[{ name: 'documentType', label: 'Document type', required: true, full: true, suggest: ['IDENTITY', 'QUALIFICATION'], hint: 'The server validates the accepted types.' }, { name: 'file', label: 'File', type: 'file', required: true, accept: '.pdf,image/png,image/jpeg', full: true }]} submitLabel="Upload document" resetOnSuccess success="Document uploaded."
            onSubmit={(v: any) => { const form = new FormData(); form.append('documentType', v.documentType); form.append('file', v.file); return api('/teachers/me/documents', { method: 'POST', form }); }} onSuccess={docs.reload} />
        </Card>
        <Card title="2. Submit for review">
          <Form fields={[{ name: 'legalName', label: 'Legal name', required: true, full: true }, { name: 'identityDocumentType', label: 'Identity document type', required: true, full: true }, { name: 'identityCountry', label: 'Issuing country', required: true, full: true, default: 'NG' }]} submitLabel={status && status !== 'UNVERIFIED' ? 'Resubmit' : 'Submit for verification'} success="Submitted. The status above shows where your review stands."
            onSubmit={(v: any) => api('/teachers/me/verification', { method: 'POST', body: v })} onSuccess={me.reload} />
        </Card>
      </div>
    </div>
  );
}
