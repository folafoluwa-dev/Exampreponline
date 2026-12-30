'use client';
import { useState } from 'react';
import { useApi } from '@/lib/hooks';
import { duration, label, num } from '@/lib/format';
import { Alert, Async, Button, Card, Empty, PageHeader, StatCard, Tabs } from '@/components/ui';
import { Bars, TrendChart } from '@/components/charts';
import { Filters } from '@/components/form';
export default function Analytics() {
  const q = useApi('/students/me/analytics');
  const adv = useApi('/students/me/analytics/advanced');
  const [by, setBy] = useState('bySubject');
  const [f, setF] = useState<any>({});
  return (
    <div className="stack">
      <PageHeader title="Learning analytics" subtitle="Built from your completed examinations." />
      <Async q={q} lines={5} isEmpty={(d: any) => !d.totals?.completedExams} empty={<Card><Empty title="No analytics yet" text="Complete your first test and your strengths and trends will appear here." action={<Button href="/student/mock-exams">Take a test</Button>} /></Card>}>
        {(d: any) => {
          const trend = (d.scoreTrend || []).filter((p: any) => (!f.from || p.date >= f.from) && (!f.to || p.date.slice(0, 10) <= f.to));
          return (
            <>
              <div className="stats">
                <StatCard label="Completed exams" value={d.totals.completedExams} />
                <StatCard label="Average score" value={num(d.totals.averageScore, '%')} tone="violet" />
                <StatCard label="Correct answers" value={d.totals.correct} hint={`${d.totals.incorrect} wrong · ${d.totals.unanswered} unanswered`} tone="green" />
                <StatCard label="Time practised" value={duration(d.totals.timeSpentSeconds)} tone="orange" />
              </div>
              <Card title="Score trend" action={d.trendDirection ? <span className="badge badge-info">{label(d.trendDirection)}</span> : null}>
                <div className="toolbar"><Filters values={f} onChange={(v: any) => setF(v)} fields={[{ name: 'from', label: 'From date', type: 'date' }, { name: 'to', label: 'To date', type: 'date' }]} /></div>
                {trend.length ? <TrendChart points={trend} /> : <Empty title="No scores in this range" />}
              </Card>
              <div className="grid-2">
                <Card title="Strongest subjects">{d.strongestSubjects?.length ? <Bars items={d.strongestSubjects.map((s: any) => ({ name: s.name, value: s.averageScore }))} /> : <Empty />}</Card>
                <Card title="Needs improvement">{d.areasForImprovement?.length ? <Bars items={d.areasForImprovement.map((s: any) => ({ name: s.name, value: s.averageScore }))} /> : <p className="muted">No weak areas identified so far.</p>}</Card>
              </div>
              <Card title="Breakdown">
                <Tabs value={by} onChange={setBy} tabs={[['bySubject', 'Subject'], ['byTopic', 'Topic'], ['byExaminationType', 'Examination']]} />
                {d[by]?.length ? <Bars items={d[by].map((s: any) => ({ name: s.name, value: s.averageScore, note: `${s.completedExams} exams · ${s.correct}/${s.questions} correct` }))} /> : <Empty />}
              </Card>
            </>
          );
        }}
      </Async>
      <Card title="Advanced insight">
        {adv.data?.premium ? <p>{adv.data.premium.insight}</p> : adv.error?.status === 403 ? <><Alert>Advanced analytics need a plan that includes them.</Alert><Button size="sm" href="/student/subscription">View plans</Button></> : <Async q={adv}>{() => <p className="muted">No insight available yet.</p>}</Async>}
      </Card>
    </div>
  );
}
