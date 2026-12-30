'use client';
import { useParams, useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { useAction, useApi } from '@/lib/hooks';
import { fmtDate, label } from '@/lib/format';
import { useTaxonomy } from '@/lib/taxonomy';
import { Alert, Async, Button, Card, PageHeader } from '@/components/ui';
export default function ExamInfo() {
  const { examId } = useParams<{ examId: string }>();
  const q = useApi(`/cbt-exams/${examId}`);
  const ent = useApi('/subscriptions/entitlements');
  const tax = useTaxonomy();
  const action = useAction();
  const router = useRouter();
  return (
    <Async q={q}>
      {(x: any) => {
        const early = x.startsAt && new Date(x.startsAt) > new Date();
        const closed = (x.endsAt && new Date(x.endsAt) < new Date()) || x.status === 'CLOSED' || x.status === 'ARCHIVED';
        const locked = x.isPremium && ent.data && !ent.data.premium;
        const rows = [['Examination', tax.typeName(x.examinationTypeId)], ['Subject', x.subjectId ? tax.subjectName(x.subjectId) : 'Multiple / mixed'], ['Mode', label(x.mode)], ['Duration', x.isTimed === false ? 'Untimed' : x.durationMinutes ? `${x.durationMinutes} minutes` : '—'], ['Questions', x.questionCount ?? '—'], ['Pass mark', x.passMark ?? '—'], ['Attempts allowed', x.maxAttempts ?? '—'], ['Negative marking', x.negativeMarkingEnabled ? `Yes${x.negativeMarksPerWrong ? ` (${x.negativeMarksPerWrong} per wrong answer)` : ''}` : 'No'], ['Review after submission', x.allowReview ? 'Allowed' : 'Not allowed']];
        return (
          <>
            <PageHeader title={x.title} subtitle={x.description} crumbs={[['Mock exams', '/student/mock-exams'], [x.title]]} />
            <div className="grid-main">
              <div className="stack">
                <Card title="Instructions"><p style={{ whiteSpace: 'pre-line' }}>{x.instructions || 'No special instructions were provided.'}</p><ul><li>The server keeps the time. Closing or refreshing the page does not pause it.</li><li>Your answers are saved as you select them.</li><li>Submit before time runs out.</li></ul></Card>
              </div>
              <Card title="Exam details">
                <ul className="list">{rows.map(([k, v]) => <li key={k as string}><span className="muted">{k}</span><strong>{v}</strong></li>)}</ul>
                {early ? <Alert tone="warn">Opens {fmtDate(x.startsAt, true)}.</Alert> : null}
                {closed ? <Alert tone="warn">This examination is closed.</Alert> : null}
                {locked ? <Alert tone="warn">This is a premium examination. <Button size="sm" href="/student/subscription">See plans</Button></Alert> : null}
                {action.error ? <Alert tone="bad">{action.error.message}</Alert> : null}
                <Button size="lg" busy={action.busy} disabled={early || closed || locked} onClick={() => action.run(() => api(`/cbt-exams/${x.id}/start`, { method: 'POST', body: {} }), (a: any) => router.push(`/student/cbt/attempt/${a.id}`))}>Start examination</Button>
              </Card>
            </div>
          </>
        );
      }}
    </Async>
  );
}
