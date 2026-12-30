'use client';
import { useState } from 'react';
import { api } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { asList, label } from '@/lib/format';
import { useTaxonomy } from '@/lib/taxonomy';
import { ActionButton, Alert, Async, Badge, Button, Card, Empty, Modal, PageHeader, Table, Unavailable, useToast } from '@/components/ui';
import { Form, Field } from '@/components/form';
export default function CbtAdmin() {
  const q = useApi('/cbt-exams');
  const tax = useTaxonomy(true);
  const [made, setMade] = useState<any[]>([]);
  const [modal, setModal] = useState<any>(null);
  const [lookup, setLookup] = useState('');
  const toast = useToast();
  const fields: Field[] = [
    { name: 'title', label: 'Title', required: true, full: true }, { name: 'examinationTypeId', label: 'Examination', type: 'select', required: true, options: tax.typeOptions }, { name: 'subjectId', label: 'Subject', type: 'select', options: tax.subjectOptions, nullable: true },
    { name: 'mode', label: 'Mode', type: 'select', options: [['CBT', 'Mock exam'], ['PRACTICE', 'Practice'], ['PAST_PAPER', 'Past paper']], default: 'CBT' },
    { name: 'durationMinutes', label: 'Duration (minutes)', type: 'number', required: true, min: 1 }, { name: 'questionCount', label: 'Question count', type: 'number', min: 1, nullable: true }, { name: 'passMark', label: 'Pass mark', type: 'number', min: 0, nullable: true }, { name: 'maxAttempts', label: 'Maximum attempts', type: 'number', min: 1 },
    { name: 'negativeMarksPerWrong', label: 'Marks deducted per wrong answer', type: 'number', min: 0, nullable: true },
    { name: 'startsAt', label: 'Opens', type: 'datetime', nullable: true }, { name: 'endsAt', label: 'Closes', type: 'datetime', nullable: true },
    { name: 'description', label: 'Description', type: 'textarea' }, { name: 'instructions', label: 'Instructions', type: 'textarea' },
    ...(['isTimed', 'negativeMarkingEnabled', 'shuffleQuestions', 'shuffleOptions', 'allowReview', 'immediateFeedback', 'isPremium'].map((n) => ({ name: n, label: label(n.replace(/([A-Z])/g, ' $1')), type: 'checkbox', default: n === 'isTimed' || n === 'allowReview' }) as Field)),
  ];
  const rows = [...made.filter((m) => !asList(q.data).some((x) => x.id === m.id)), ...asList(q.data)];
  const saved = (r: any) => { setMade((s) => [r, ...s.filter((x) => x.id !== r.id)]); setModal(null); toast('Examination saved.'); q.reload(); };
  async function open() {
    try { const r = await api(`/cbt-exams/${lookup.trim()}`); setModal({ kind: 'edit', row: r }); } catch (e: any) { toast(e.message, 'bad'); }
  }
  return (
    <div className="stack">
      <PageHeader title="CBT examinations" actions={<Button onClick={() => setModal({ kind: 'new' })}>New examination</Button>} />
      <Alert tone="warn">The list shows what the public examination list returns. Drafts may not appear after you leave this page; keep the ID to reopen one.</Alert>
      <Card>
        <div className="toolbar"><div className="filters"><label><input aria-label="Examination ID" placeholder="Open by ID" value={lookup} onChange={(e) => setLookup(e.target.value)} /></label><Button variant="secondary" disabled={!lookup.trim()} onClick={open}>Open</Button></div></div>
        <Async q={q}>{() => <Table rows={rows} empty={<Empty title="No examinations" />} columns={[
          { header: 'Title', cell: (r: any) => <><strong>{r.title}</strong><br /><small className="mono muted">{r.id}</small></> }, { header: 'Mode', cell: (r: any) => label(r.mode) }, { header: 'Duration', cell: (r: any) => `${r.durationMinutes ?? '—'} min` }, { header: 'Status', cell: (r: any) => (r.status ? <Badge value={r.status} /> : '—') },
          { header: 'Actions', cell: (r: any) => <div className="row tight"><Button size="sm" variant="secondary" onClick={() => setModal({ kind: 'edit', row: r })}>Edit</Button><Button size="sm" variant="ghost" onClick={() => setModal({ kind: 'questions', row: r })}>Questions</Button>
            {r.status === 'DRAFT' ? <ActionButton confirm="Publish this examination?" run={() => api(`/admin/cbt-exams/${r.id}/publish`, { method: 'POST' })} success="Published." onDone={() => { setMade([]); q.reload(); }}>Publish</ActionButton> : null}
            <ActionButton variant="danger" confirm="Archive this examination?" run={() => api(`/admin/cbt-exams/${r.id}`, { method: 'DELETE' })} success="Archived." onDone={() => { setMade((s) => s.filter((x) => x.id !== r.id)); q.reload(); }}>Archive</ActionButton></div> },
        ]} />}</Async>
      </Card>
      <Unavailable title="Attempts and results cannot be inspected here" reason="There is no administrative view of student attempts yet." needs={['GET /admin/cbt-exams (all statuses)', 'GET /admin/cbt-exams/:id/attempts']} />
      {modal && modal.kind !== 'questions' ? <Modal wide title={modal.kind === 'new' ? 'New examination' : 'Edit examination'} onClose={() => setModal(null)}><Form fields={fields} initial={modal.row} onSubmit={(v: any) => api(`/admin/cbt-exams${modal.row ? `/${modal.row.id}` : ''}`, { method: modal.row ? 'PATCH' : 'POST', body: v })} onSuccess={saved} /></Modal> : null}
      {modal?.kind === 'questions' ? <Modal wide title={`Questions for ${modal.row.title}`} onClose={() => setModal(null)}>
        <p className="muted">Paste published question IDs in the order they should appear. This sets the examination’s question list.</p>
        <Form fields={[{ name: 'ids', label: 'Question IDs (one per line)', type: 'list', required: true, rows: 8 }, { name: 'points', label: 'Points per question', type: 'number', min: 0, default: 1, required: true }]} submitLabel="Save questions" success="Questions saved." onSubmit={(v: any) => api(`/admin/cbt-exams/${modal.row.id}/questions`, { method: 'POST', body: { questions: v.ids.map((questionId: string, i: number) => ({ questionId, order: i + 1, points: v.points })) } })} />
        <p><Button variant="secondary" href="/admin/questions">Find question IDs in the bank</Button></p>
      </Modal> : null}
    </div>
  );
}
