'use client';
import { useState } from 'react';
import { api } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { asList, fmtDate, label, num, pick } from '@/lib/format';
import { ActionButton, Alert, Async, Badge, Button, Card, Empty, Modal, PageHeader, RecordView, Table, useToast } from '@/components/ui';
import { Filters, Form } from '@/components/form';
import { fromOptions, LETTERS, stripOptionFields, toOptions, useQuestionFields } from '@/components/question-fields';
const E = '/admin/extractions/questions';
function Review({ id, onClose, onChange }: any) {
  const q = useApi(`${E}/${id}`);
  const fields = useQuestionFields().filter((f) => !['image'].includes(f.name)).map((f) => (f.name === 'examinationTypeId' ? { ...f, required: true } : f.name === 'examinationYear' ? { ...f, name: 'year' } : f));
  const toast = useToast();
  const done = () => { onChange(); onClose(); };
  return (
    <Modal wide title="Review extracted question" onClose={onClose}>
      <Async q={q}>
        {(x: any) => {
          const opts = fromOptions(asList(x.options).map((o: any, i: number) => ({ label: o.label || LETTERS[i], content: o.content || o.text || String(o), isCorrect: o.isCorrect || (o.label || LETTERS[i]) === x.proposedAnswer })));
          return (
            <div className="stack">
              <div className="tags"><Badge value={x.status} /><span className="chip">Confidence: {x.confidence != null ? num(Number(x.confidence) <= 1 ? Number(x.confidence) * 100 : x.confidence, '%') : 'not given'}</span><span className="chip">Source question {x.sourceQuestionNumber || '—'}</span></div>
              <Alert tone="warn">Machine-extracted. Check it against the source before approving. Approval publishes it to the question bank.</Alert>
              {x.processingError ? <Alert tone="bad">{x.processingError}</Alert> : null}
              <Form initial={{ ...x, ...opts, examinationTypeId: x.suggestedExaminationTypeId, subjectId: x.suggestedSubjectId, topicId: x.suggestedTopicId, year: x.suggestedYear, difficulty: x.suggestedDifficulty, questionType: x.suggestedQuestionType || 'SINGLE_CHOICE' }} fields={fields} submitLabel="Save corrections" success="Corrections saved."
                onSubmit={(v: any) => {
                  const options = toOptions(v);
                  const { topicId, ...rest } = stripOptionFields(v) as any;
                  return api(`${E}/${id}`, { method: 'PATCH', body: { ...rest, topicIds: topicId ? [topicId] : [], options: options.map((o) => ({ label: o.label, content: o.content })), proposedAnswer: options.find((o) => o.isCorrect)?.label } });
                }} onSuccess={q.reload} />
              <div className="row">
                <ActionButton variant="primary" confirm="Approve and publish this question?" reason="Review notes" run={(notes: string) => api(`${E}/${id}/approve`, { method: 'POST', body: { notes } })} success="Approved and published." onDone={done}>Approve</ActionButton>
                <ActionButton variant="danger" confirm="Reject this extraction?" reason="Review notes" run={(notes: string) => api(`${E}/${id}/reject`, { method: 'POST', body: { notes } })} success="Rejected." onDone={done}>Reject</ActionButton>
                <ActionButton reason="Notes" title="Reprocess this question" run={(notes: string) => api(`${E}/${id}/reprocess`, { method: 'POST', body: { notes } })} success="Queued for reprocessing." onDone={done}>Reprocess</ActionButton>
              </div>
            </div>
          );
        }}
      </Async>
    </Modal>
  );
}
function Job({ id }: { id: string }) {
  const job = useApi(`/admin/extractions/${id}`);
  const [f, setF] = useState<any>({ status: 'PENDING_REVIEW' });
  const q = useApi(`/admin/extractions/${id}/questions`, { status: f.status });
  const [picked, setPicked] = useState<string[]>([]);
  const [open, setOpen] = useState('');
  const rows = asList(q.data);
  const refresh = () => { setPicked([]); q.reload(); job.reload(); };
  const bulk = (kind: 'approve' | 'reject') => async () => {
    const r = await api(`${E}/bulk/${kind}`, { method: 'POST', body: { ids: picked } });
    refresh();
    if (r?.failed) throw new Error(`${r.failed} of ${picked.length} could not be processed.`);
  };
  return (
    <div className="stack">
      <Card title="Job"><Async q={job}>{(j: any) => <><RecordView record={j} omit={['questions', 'pages']} /><div className="row" style={{ marginTop: 12 }}><ActionButton confirm="Queue this job again?" run={() => api(`/admin/extractions/${id}/retry`, { method: 'POST' })} success="Retry queued." onDone={refresh}>Retry job</ActionButton></div></>}</Async></Card>
      <Card title="Extracted questions">
        <div className="toolbar"><Filters values={f} onChange={(v: any) => { setF(v); setPicked([]); }} fields={[{ name: 'status', label: 'Status', options: ['PENDING_REVIEW', 'NEEDS_CORRECTION', 'APPROVED', 'REJECTED', 'DUPLICATE'].map((s) => [s, label(s)]) }]} />
          <div className="row"><ActionButton disabled={!picked.length} confirm={`Approve and publish ${picked.length} question(s)? Make sure you reviewed each one.`} run={bulk('approve')} success="Approved." >Approve selected ({picked.length})</ActionButton><ActionButton variant="danger" disabled={!picked.length} confirm={`Reject ${picked.length} question(s)?`} run={bulk('reject')} success="Rejected.">Reject selected</ActionButton></div></div>
        <Async q={q}>{() => <Table rows={rows} empty={<Empty title="No questions with this status" />} columns={[
          { header: 'Select', cell: (x: any) => <input type="checkbox" aria-label="Select question" checked={picked.includes(x.id)} onChange={(e) => setPicked(e.target.checked ? [...picked, x.id] : picked.filter((i) => i !== x.id))} /> },
          { header: 'Question', cell: (x: any) => String(x.stem || 'No text extracted').slice(0, 120) }, { header: 'Confidence', cell: (x: any) => (x.confidence != null ? String(x.confidence) : '—') }, { header: 'Status', cell: (x: any) => <Badge value={x.status} /> },
          { header: 'Review', cell: (x: any) => <Button size="sm" variant="secondary" onClick={() => setOpen(x.id)}>Open</Button> },
        ]} />}</Async>
      </Card>
      {open ? <Review id={open} onClose={() => setOpen('')} onChange={refresh} /> : null}
    </div>
  );
}
export default function Extractions() {
  const q = useApi('/admin/extractions');
  const [job, setJob] = useState('');
  return (
    <div className="stack">
      <PageHeader title="AI extraction review" subtitle="Nothing is published until a person approves it." actions={<Button variant="secondary" href="/admin/past-papers">Upload a source</Button>} />
      <Card title="Jobs">
        <Async q={q}>{(d: any) => <Table rows={asList(d)} empty={<Empty title="No extraction jobs" text="Upload a licensed source, then start extraction." />} columns={[
          { header: 'Source', cell: (j: any) => pick(j, 'scanSource.title', 'source.title', 'title', 'scanSourceId', 'id') }, { header: 'Status', cell: (j: any) => <Badge value={j.status} /> }, { header: 'Created', cell: (j: any) => fmtDate(j.createdAt, true) },
          { header: 'Open', cell: (j: any) => <Button size="sm" variant={job === j.id ? 'primary' : 'secondary'} onClick={() => setJob(j.id)}>Review</Button> },
        ]} />}</Async>
      </Card>
      {job ? <Job key={job} id={job} /> : null}
    </div>
  );
}
