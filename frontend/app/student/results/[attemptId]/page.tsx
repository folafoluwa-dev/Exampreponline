'use client';
import { useParams } from 'next/navigation';
import { useApi } from '@/lib/hooks';
import { duration, fmtDate, num } from '@/lib/format';
import { Alert, Async, Badge, Button, Card, PageHeader, RecordView, StatCard } from '@/components/ui';
import { Ring } from '@/components/charts';
export default function Result() {
  const { attemptId } = useParams<{ attemptId: string }>();
  const q = useApi(`/exam-attempts/${attemptId}/result`);
  const review = useApi(q.data ? `/exam-attempts/${attemptId}/review` : null);
  return (
    <div className="stack">
      <PageHeader title="Result" crumbs={[['Results', '/student/results'], ['Attempt']]} actions={<Button variant="secondary" href="/student/mock-exams">Take another</Button>} />
      <Async q={q}>
        {(r: any) => (
          <>
            <Card>
              <div className="row" style={{ gap: 28 }}>
                <Ring value={Number(r.percentage)} caption="Score" />
                <div><h2>{num(r.score)} out of {num(r.maxScore)}</h2>{r.passed === true ? <Badge value="Passed" tone="ok" /> : r.passed === false ? <Badge value="Not passed" tone="bad" /> : null} {r.grade ? <Badge value={`Grade ${r.grade}`} tone="info" /> : null}<p className="muted">Submitted {fmtDate(r.submittedAt, true)} · time used {duration(r.timeSpentSeconds)}</p></div>
              </div>
            </Card>
            <div className="stats">
              <StatCard label="Correct" value={r.correctCount} tone="green" />
              <StatCard label="Wrong" value={r.wrongCount} tone="orange" />
              <StatCard label="Unanswered" value={r.unansweredCount} tone="violet" />
              <StatCard label="Questions" value={r.totalQuestions} />
            </div>
            {r.statistics && typeof r.statistics === 'object' ? <Card title="Breakdown"><RecordView record={r.statistics} /></Card> : null}
          </>
        )}
      </Async>
      {q.data ? (
        <Card title="Answer review">
          {review.error ? <Alert tone="warn">Review is not available for this attempt: {review.error.message}</Alert> : (
            <Async q={review}>
              {(d: any) => (
                <div className="stack">
                  {(d.questions || []).map((x: any, i: number) => (
                    <div key={x.id || i}>
                      <p className="stem"><strong>{i + 1}.</strong> {x.stem} {x.isCorrect === true ? <Badge value="Correct" tone="ok" /> : x.isCorrect === false ? <Badge value="Wrong" tone="bad" /> : <Badge value="Not answered" tone="warn" />}</p>
                      {(x.options || []).map((o: any) => <div key={o.id} className={`option${o.isCorrect ? ' right' : o.id === x.selectedOptionId ? ' wrong' : ''}`}><b>{o.label}</b><span>{o.content}{o.id === x.selectedOptionId ? ' — your answer' : ''}{o.isCorrect ? ' — correct answer' : ''}</span></div>)}
                      {x.explanation ? <Alert>{x.explanation}</Alert> : null}
                    </div>
                  ))}
                </div>
              )}
            </Async>
          )}
        </Card>
      ) : null}
    </div>
  );
}
