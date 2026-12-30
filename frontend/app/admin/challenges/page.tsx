'use client';
import { useState } from 'react';
import { api } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { asList, fmtDate, label } from '@/lib/format';
import { useTaxonomy } from '@/lib/taxonomy';
import { ActionButton, Async, Badge, Button, Empty, Modal, PageHeader, Table } from '@/components/ui';
import { Resource } from '@/components/resource';
import { Form, Field } from '@/components/form';
import { DIFFICULTY } from '@/components/question-fields';
const G = '/admin/gamification/challenges';
function People({ c }: any) {
  const people = useApi(`${G}/${c.id}/participants`, { page: 1, limit: 30 });
  const board = useApi(`${G}/${c.id}/leaderboard`, { page: 1, limit: 30 });
  return (
    <div className="stack">
      <h3>Participants</h3>
      <Async q={people}>{(d: any) => <Table rows={asList(d)} empty={<Empty title="Nobody has joined" />} columns={[{ header: 'Participant', cell: (p: any) => p.user?.email || p.displayName || p.userId }, { header: 'Status', cell: (p: any) => <Badge value={p.status} /> }, { header: 'Score', cell: (p: any) => p.score ?? '—' }]} />}</Async>
      <h3>Ranking</h3>
      <Async q={board}>{(d: any) => <Table rows={(d.entries || []).map((e: any) => ({ ...e, id: e.rank + e.displayName }))} empty={<Empty title="No ranking yet" />} columns={[{ header: 'Rank', cell: (e: any) => e.rank }, { header: 'Name', cell: (e: any) => e.displayName }, { header: 'Score', cell: (e: any) => e.score }]} />}</Async>
    </div>
  );
}
export default function Challenges() {
  const tax = useTaxonomy(true);
  const [open, setOpen] = useState<any>(null);
  const fields: Field[] = [
    { name: 'title', label: 'Title', required: true, full: true }, { name: 'challengeType', label: 'Type', type: 'select', options: ['WEEKLY', 'DAILY', 'TOPIC', 'EXAM', 'CUSTOM'].map((s) => [s, label(s)]) },
    { name: 'examinationTypeId', label: 'Examination', type: 'select', nullable: true, options: tax.typeOptions }, { name: 'subjectId', label: 'Subject', type: 'select', nullable: true, options: tax.subjectOptions }, { name: 'difficulty', label: 'Difficulty', type: 'select', options: DIFFICULTY },
    { name: 'startsAt', label: 'Starts', type: 'datetime', required: true }, { name: 'endsAt', label: 'Ends', type: 'datetime', required: true },
    { name: 'questionCount', label: 'Question count', type: 'number', min: 1 }, { name: 'durationMinutes', label: 'Duration (minutes)', type: 'number', min: 1, nullable: true }, { name: 'rewardPoints', label: 'Reward points', type: 'number', min: 0 }, { name: 'rewardBadgeSlug', label: 'Reward badge slug' },
    { name: 'maxParticipants', label: 'Maximum participants', type: 'number', min: 1 }, { name: 'minPoints', label: 'Minimum points to join', type: 'number', min: 0 },
    { name: 'description', label: 'Description', type: 'textarea', nullable: true }, { name: 'instructions', label: 'Instructions', type: 'textarea', nullable: true },
    { name: 'allowLateJoin', label: 'Allow late joining', type: 'checkbox', default: true }, { name: 'shuffleQuestions', label: 'Shuffle questions', type: 'checkbox', default: true }, { name: 'shuffleOptions', label: 'Shuffle options', type: 'checkbox', default: true }, { name: 'allowReview', label: 'Allow review', type: 'checkbox', default: true },
  ];
  const toBody = ({ maxParticipants, minPoints, allowLateJoin, ...v }: any) => {
    if (new Date(v.endsAt) <= new Date(v.startsAt)) throw new Error('The end must be after the start.');
    return { ...v, participationRules: { allowLateJoin, ...(maxParticipants !== undefined ? { maxParticipants } : {}), ...(minPoints !== undefined ? { minPoints } : {}) } };
  };
  const editable = (r: any) => ['DRAFT', 'SCHEDULED'].includes(r.status);
  return (
    <>
      <PageHeader title="Challenges" />
      <Resource list={`${G}?status=all`} noun="Challenge" createPath={G} createFields={fields} updatePath={(r: any) => `${G}/${r.id}`} fetchOne={(r: any) => `${G}/${r.id}`} toBody={toBody}
        initial={(r: any) => ({ ...r, ...r.rules, ...r.rules?.participationRules, difficulty: r.rules?.difficulties?.[0], rewardBadgeSlug: r.rules?.rewards?.badgeSlug })}
        filters={[{ name: 'search', label: 'Search' }, { name: 'challengeStatus', label: 'Status', options: ['DRAFT', 'SCHEDULED', 'ACTIVE', 'COMPLETED', 'CANCELLED'].map((s) => [s, label(s)]) }]}
        columns={[{ header: 'Title', cell: (r: any) => <strong>{r.title}</strong> }, { header: 'Schedule', cell: (r: any) => `${fmtDate(r.startsAt)} – ${fmtDate(r.endsAt)}` }, { header: 'Questions', cell: (r: any) => r.questionCount }, { header: 'Status', cell: (r: any) => <Badge value={r.status} /> }]}
        rowActions={(r: any, reload: any) => (<>
          <Button size="sm" variant="ghost" onClick={() => setOpen({ kind: 'people', c: r })}>Participation</Button>
          {editable(r) ? <Button size="sm" variant="ghost" onClick={() => setOpen({ kind: 'questions', c: r })}>Set questions</Button> : null}
          {r.status === 'DRAFT' ? <ActionButton confirm="Publish this challenge?" run={() => api(`${G}/${r.id}/publish`, { method: 'POST' })} success="Published." onDone={reload}>Publish</ActionButton> : null}
          {r.status !== 'CANCELLED' ? <ActionButton variant="danger" confirm="Archive and cancel this challenge?" run={() => api(`${G}/${r.id}/archive`, { method: 'POST' })} success="Archived." onDone={reload}>Archive</ActionButton> : null}
        </>)} />
      {open?.kind === 'people' ? <Modal wide title={open.c.title} onClose={() => setOpen(null)}><People c={open.c} /></Modal> : null}
      {open?.kind === 'questions' ? <Modal wide title="Set challenge questions" onClose={() => setOpen(null)}><Form fields={[{ name: 'questionIds', label: 'Published question IDs (one per line)', type: 'list', required: true, rows: 8 }]} submitLabel="Save questions" success="Questions saved." onSubmit={(v: any) => api(`${G}/${open.c.id}/questions`, { method: 'POST', body: v })} /></Modal> : null}
    </>
  );
}
