'use client';
import Link from 'next/link';
import { FiCheckSquare, FiTrendingUp, FiAward, FiZap, FiTarget, FiArrowRight } from 'react-icons/fi';
import { useApi } from '@/lib/hooks';
import { useAuth } from '@/lib/auth';
import { asList, fmtDate, num, pick } from '@/lib/format';
import { Async, Badge, Button, Card, Empty, PageHeader, StatCard } from '@/components/ui';
import { Bars, Ring, TrendChart } from '@/components/charts';
export default function Dashboard() {
  const { user } = useAuth();
  const q = useApi('/students/me/dashboard');
  const streak = useApi('/students/me/gamification/streaks');
  const analytics = useApi('/students/me/analytics');
  const recs = useApi('/students/me/recommendations');
  const challenges = useApi('/students/me/gamification/challenges', { status: 'active', page: 1, limit: 3 });
  const live = asList(challenges.data);
  return (
    <div className="stack">
      <PageHeader title="Dashboard" subtitle={`Welcome back, ${user?.firstName}.`} actions={<Button href="/student/practice">Practise now <FiArrowRight /></Button>} />
      {live.length ? <div className="banner"><div><h2>{live[0].title} is live</h2><p>{live[0].questionCount ? `${live[0].questionCount} questions · ` : ''}ends {fmtDate(live[0].endsAt, true)}</p></div><Button href={`/student/challenges/${live[0].id}`}>View challenge</Button></div> : null}
      <Async q={q} lines={5}>
        {(d: any) => {
          const attempts = asList(d.recentAttempts);
          const last = attempts.find((a) => pick(a, 'result.percentage', 'percentage') !== undefined);
          const plan = d.currentStudyPlan;
          return (
            <>
              <div className="stats">
                <StatCard label="Exams attempted" value={d.summary?.totalExamsAttempted ?? 0} icon={<FiCheckSquare />} href="/student/history" />
                <StatCard label="Average score" value={num(d.summary?.averageScore, '%')} icon={<FiTrendingUp />} tone="violet" href="/student/analytics" />
                <StatCard label="Highest score" value={num(d.summary?.highestScore, '%')} icon={<FiAward />} tone="orange" href="/student/results" />
                <StatCard label="Study streak" value={streak.data ? `${streak.data.currentStreakDays} days` : '—'} hint={streak.data ? `Longest: ${streak.data.longestStreakDays}` : undefined} icon={<FiZap />} tone="green" href="/student/achievements" />
              </div>
              <div className="grid">
                <Card title="Last exam performance" action={<Link href="/student/results">View all</Link>}>
                  {last ? <div className="row"><Ring value={Number(pick(last, 'result.percentage', 'percentage'))} caption="Score" /><div><strong>{pick(last, 'title', 'cbtExam.title') || 'Examination'}</strong><p className="muted">{fmtDate(pick(last, 'submittedAt', 'startedAt'))}</p><Button size="sm" variant="secondary" href={`/student/results/${pick(last, 'attemptId', 'id')}`}>Review result</Button></div></div>
                    : <Empty title="No results yet" text="Finish a test to see your score here." />}
                </Card>
                <Card title="Areas to improve" action={<Link href="/student/analytics">View all</Link>}>
                  {asList(analytics.data?.weakestSubjects).length ? <Bars items={asList(analytics.data.weakestSubjects).slice(0, 4).map((s) => ({ name: s.name, value: Number(s.averageScore) }))} /> : <Empty title="Not enough data" text="Weak subjects appear after you complete tests." />}
                </Card>
                <Card title="Study plan" action={<Link href="/student/study-plan">Open</Link>}>
                  {plan ? <><strong>{plan.title}</strong><p className="muted">Until {fmtDate(plan.endDate)}</p><Bars unit="" items={[{ name: 'Tasks done', value: plan.progress?.completedTasks || 0, note: `of ${plan.progress?.totalTasks || 0}` }]} /></>
                    : <Empty title="No active plan" action={<Button size="sm" href="/student/study-plan">Create a plan</Button>} />}
                </Card>
              </div>
              <Card title="Performance trend">{d.scoreTrend?.length ? <TrendChart points={d.scoreTrend} /> : <Empty title="No trend yet" text="Your average score by day will be charted here." />}</Card>
              <div className="grid-2">
                <Card title="Recent attempts" action={<Link href="/student/history">History</Link>}>
                  {attempts.length ? <ul className="list">{attempts.slice(0, 5).map((a) => <li key={a.id}><div className="grow"><strong>{pick(a, 'title', 'cbtExam.title') || 'Examination'}</strong><small>{fmtDate(a.startedAt, true)}</small></div>{a.status ? <Badge value={a.status} /> : null}<Link href={a.status === 'IN_PROGRESS' ? `/student/cbt/attempt/${a.id}` : `/student/results/${pick(a, 'attemptId', 'id')}`}>{a.status === 'IN_PROGRESS' ? 'Resume' : 'Open'}</Link></li>)}</ul> : <Empty title="No attempts yet" />}
                </Card>
                <Card title="Recommended next steps">
                  {recs.data?.messages?.length ? <ul>{recs.data.messages.map((m: string) => <li key={m}>{m}</li>)}</ul> : <Empty icon={<FiTarget />} title="Start with a practice set" text="Suggestions are built from your completed tests." action={<Button size="sm" href="/student/practice">Practise</Button>} />}
                </Card>
              </div>
            </>
          );
        }}
      </Async>
    </div>
  );
}
