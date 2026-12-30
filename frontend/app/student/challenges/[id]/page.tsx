'use client';
import { useParams, useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { fmtDate, label, num } from '@/lib/format';
import { ActionButton, Alert, Async, Badge, Button, Card, Empty, PageHeader } from '@/components/ui';
export default function Challenge() {
  const { id } = useParams<{ id: string }>();
  const base = `/students/me/gamification/challenges/${id}`;
  const q = useApi(base);
  const board = useApi('/leaderboards', { scope: 'challenge', challengeId: id, page: 1, limit: 10 });
  const done = q.data?.progress?.participantStatus === 'COMPLETED' || q.data?.participant?.status === 'COMPLETED';
  const result = useApi(done ? `${base}/result` : null);
  const router = useRouter();
  async function start() {
    const r = await api(`${base}/start`, { method: 'POST' });
    try { localStorage.setItem(`epo.challenge.${r.attempt.id}`, JSON.stringify(id)); } catch {}
    router.push(`/student/cbt/attempt/${r.attempt.id}`);
  }
  return (
    <Async q={q}>
      {(c: any) => {
        const joined = c.progress?.joined || !!c.participant;
        const attempt = c.progress?.latestAttempt;
        const now = Date.now();
        const open = c.status === 'ACTIVE' && new Date(c.startsAt).getTime() <= now && new Date(c.endsAt).getTime() > now;
        return (
          <div className="stack">
            <PageHeader title={c.title} subtitle={c.description} crumbs={[['Challenges', '/student/challenges'], [c.title]]} actions={<Badge value={c.status} />} />
            <div className="grid-main">
              <div className="stack">
                <Card title="Rules"><p style={{ whiteSpace: 'pre-line' }}>{c.instructions || 'No special instructions.'}</p>
                  <ul>{c.participationRules?.minPoints ? <li>Minimum {c.participationRules.minPoints} points to join.</li> : null}{c.participationRules?.maxParticipants ? <li>Limited to {c.participationRules.maxParticipants} participants.</li> : null}{c.participationRules?.allowLateJoin === false ? <li>No late joining.</li> : null}<li>Worth {c.rewardPoints} points.</li></ul></Card>
                {result.data ? <Card title="Your result">{result.data.result ? <><h2>{num(result.data.result.percentage, '%')}</h2><p>{result.data.result.correctCount} correct of {result.data.result.totalQuestions}. {result.data.rewards?.points || 0} points earned.</p><Button size="sm" href={`/student/results/${result.data.result.attemptId}`}>Review answers</Button></> : <p className="muted">No result recorded.</p>}</Card> : null}
                <Card title="Ranking">{board.data?.entries?.length ? <ul className="list">{board.data.entries.map((e: any) => <li key={e.rank + e.displayName}><strong>#{e.rank}</strong><span className="grow">{e.displayName}{e.isCurrentUser ? ' (you)' : ''}</span><strong>{e.score}</strong></li>)}</ul> : <Empty title="No ranking available" text={board.error?.message} />}</Card>
              </div>
              <Card title="Participation">
                <ul className="list">{[['Starts', fmtDate(c.startsAt, true)], ['Ends', fmtDate(c.endsAt, true)], ['Duration', c.durationMinutes ? `${c.durationMinutes} min` : '—'], ['Questions', c.questionCount], ['Participants', c.participantCount], ['Your status', joined ? label(c.progress?.participantStatus || c.participant?.status) : 'Not joined']].map(([k, v]) => <li key={k as string}><span className="muted">{k}</span><strong>{v}</strong></li>)}</ul>
                {done ? <Alert tone="ok">You have completed this challenge.</Alert>
                  : !open ? <Alert tone="warn">{new Date(c.startsAt).getTime() > now ? 'Not open yet.' : 'This challenge is closed.'}</Alert> : null}
                {!done && !joined && ['ACTIVE', 'SCHEDULED'].includes(c.status) && new Date(c.endsAt).getTime() > now ? <ActionButton size="md" variant="primary" run={() => api(`${base}/join`, { method: 'POST' })} success="You joined the challenge." onDone={q.reload}>Join challenge</ActionButton> : null}
                {!done && joined && open && !['SUBMITTED', 'GRADED'].includes(attempt?.status) ? (attempt?.status === 'IN_PROGRESS' ? <Button href={`/student/cbt/attempt/${attempt.id}`}>Continue attempt</Button> : <ActionButton size="md" variant="primary" confirm="The timer starts as soon as you continue." run={start} success="Challenge started.">Start challenge</ActionButton>) : null}
                {!done && ['SUBMITTED', 'GRADED'].includes(attempt?.status) ? <ActionButton size="md" variant="primary" run={() => api(`${base}/complete`, { method: 'POST', body: { attemptId: attempt.id } })} success="Challenge completed." onDone={q.reload}>Claim completion</ActionButton> : null}
              </Card>
            </div>
          </div>
        );
      }}
    </Async>
  );
}
