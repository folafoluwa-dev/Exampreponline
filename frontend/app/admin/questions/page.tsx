'use client';
import { useState } from 'react';
import { api } from '@/lib/api';
import { useTaxonomy } from '@/lib/taxonomy';
import { label } from '@/lib/format';
import { ActionButton, Badge, Button, PageHeader } from '@/components/ui';
import { Resource } from '@/components/resource';
import { DIFFICULTY, fromOptions, stripOptionFields, toOptions, useQuestionFields } from '@/components/question-fields';
async function toBody(v: any, row: any) {
  const { image, explanation, ...rest } = v;
  const body: any = { ...stripOptionFields(rest), options: toOptions(v) };
  let imageMediaId;
  if (image) { const form = new FormData(); form.append('file', image); imageMediaId = (await api('/media', { method: 'POST', form })).id; }
  if (imageMediaId) body.imageMediaId = imageMediaId;
  if (explanation) body.explanation = { content: explanation };
  else if (explanation === null && row) await api(`/questions/${row.id}/explanation`, { method: 'DELETE' });
  return body;
}
export default function Questions() {
  const tax = useTaxonomy(true);
  const fields = useQuestionFields();
  const [round, setRound] = useState(0);
  const STEPS: [string, string, string[]][] = [['submit-review', 'Submit for review', ['DRAFT']], ['approve', 'Approve', ['IN_REVIEW', 'PENDING_REVIEW']], ['reject', 'Reject', ['IN_REVIEW', 'PENDING_REVIEW']], ['publish', 'Publish', ['APPROVED']], ['archive', 'Archive', ['DRAFT', 'PUBLISHED', 'APPROVED', 'REJECTED']]];
  const statusOf = (r: any) => r.publicationStatus || r.status;
  return (
    <>
      <PageHeader title="Question bank" actions={<Button variant="secondary" href="/admin/questions/import">Import questions</Button>} />
      <Resource key={round} list="/questions/admin" noun="Question" createPath="/questions" createFields={fields} updatePath={(r: any) => `/questions/${r.id}`} fetchOne={(r: any) => `/questions/admin/${r.id}`}
        initial={(r: any) => ({ ...r, ...fromOptions(r.options), topicId: r.topicId || r.topics?.[0]?.id, explanation: r.explanation?.content })} toBody={toBody}
        filters={[{ name: 'search', label: 'Search' }, { name: 'examinationTypeId', label: 'Examination', options: tax.typeOptions }, { name: 'subjectId', label: 'Subject', options: tax.subjectOptions }, { name: 'year', label: 'Year', type: 'number' }, { name: 'difficulty', label: 'Difficulty', options: DIFFICULTY }, { name: 'publicationStatus', label: 'Status', options: ['DRAFT', 'IN_REVIEW', 'APPROVED', 'REJECTED', 'PUBLISHED', 'ARCHIVED'].map((s) => [s, label(s)]) }]}
        columns={[{ header: 'Question', cell: (r: any) => String(r.stem || '').slice(0, 110) }, { header: 'Subject', cell: (r: any) => tax.subjectName(r.subjectId) }, { header: 'Year', cell: (r: any) => r.examinationYear || '—' }, { header: 'Status', cell: (r: any) => <Badge value={statusOf(r)} /> }]}
        rowActions={(r: any, reload: any) => STEPS.filter(([, , from]) => from.includes(statusOf(r))).map(([step, text]) => <ActionButton key={step} confirm={step === 'archive' || step === 'publish' ? `${text} this question?` : undefined} run={() => api(`/questions/${r.id}/${step}`, { method: 'POST' })} success={`${text}: done.`} onDone={reload}>{text}</ActionButton>)}
        remove={{ label: 'Delete', confirm: 'Delete and archive this question?', path: (r: any) => `/questions/${r.id}` }} />
    </>
  );
}
