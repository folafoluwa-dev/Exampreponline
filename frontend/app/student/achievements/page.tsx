'use client';
import { useState } from 'react';
import { FiAward, FiZap, FiStar } from 'react-icons/fi';
import { useApi } from '@/lib/hooks';
import { asList, fmtDate, label, safeUrl } from '@/lib/format';
import { Async, Button, Card, Empty, PageHeader, Pagination, StatCard } from '@/components/ui';
export default function Achievements() {
  const badges = useApi('/students/me/gamification/badges');
  const streak = useApi('/students/me/gamification/streaks');
  const [page, setPage] = useState(1);
  const points = useApi('/students/me/gamification/points', { page, limit: 10 });
  return (
    <div className="stack">
      <PageHeader title="Achievements" />
      <div className="stats">
        <StatCard label="Points balance" value={points.data?.balance} icon={<FiStar />} tone="orange" />
        <StatCard label="Badges earned" value={badges.data?.total} icon={<FiAward />} />
        <StatCard label="Current streak" value={streak.data ? `${streak.data.currentStreakDays} days` : '—'} hint={streak.data ? (streak.data.todayActive ? 'Active today' : 'Complete a test today to continue') : undefined} icon={<FiZap />} tone="green" />
      </div>
      <Card title="Badges">
        <Async q={badges} isEmpty={(d: any) => !d.earned?.length} empty={<Empty icon={<FiAward />} title="No badges yet" text="Badges are awarded for completed tests and challenges." action={<Button size="sm" href="/student/challenges">See challenges</Button>} />}>
          {(d: any) => <div className="grid">{d.earned.map((b: any) => <div key={b.id} className="card">{safeUrl(b.iconUrl) ? <img src={safeUrl(b.iconUrl)!} alt="" width={48} /> : <span className="feature-icon"><FiAward /></span>}<h3>{b.name}</h3><p className="muted">{b.description || b.awardReason}</p><small>Earned {fmtDate(b.awardedAt)}</small></div>)}</div>}
        </Async>
      </Card>
      <Card title="Points history">
        <Async q={points} isEmpty={(d: any) => !d.history?.length} empty={<Empty title="No points yet" />}>
          {(d: any) => (<><ul className="list">{asList(d.history).map((h) => <li key={h.id}><div className="grow"><strong>{h.description || label(h.reason)}</strong><small>{fmtDate(h.createdAt, true)}</small></div><strong>{h.delta > 0 ? `+${h.delta}` : h.delta}</strong></li>)}</ul><Pagination meta={d.meta} page={page} onPage={setPage} /></>)}
        </Async>
      </Card>
    </div>
  );
}
