'use client';
import Link from 'next/link';
import { api } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { LeaderboardView } from '@/components/catalog';
import { ActionButton, Async, Card, PageHeader } from '@/components/ui';
export default function Rankings() {
  const privacy = useApi('/students/me/gamification/privacy');
  const mine = useApi('/students/me/gamification/rankings');
  const out = privacy.data?.leaderboardOptOut;
  return (
    <div className="stack">
      <PageHeader title="Leaderboard" subtitle="Only display names, avatars and scores are shown to others." />
      <LeaderboardView key={String(out)} />
      <div className="grid-2">
        <Card title="Your challenge rankings">{mine.data?.challenges?.length ? <ul className="list">{mine.data.challenges.map((c: any) => <li key={c.challengeId}><Link href={`/student/challenges/${c.challengeId}`}>{c.title}</Link><span>{c.rank ? `#${c.rank}` : 'Unranked'} · {c.score}</span></li>)}</ul> : <Async q={mine}>{() => <p className="muted">Join a challenge to earn a ranking.</p>}</Async>}</Card>
        <Card title="Privacy">
          <Async q={privacy}>{() => (<><p>{out ? 'You are currently hidden from public rankings.' : 'You currently appear in rankings.'}</p><ActionButton size="md" run={() => api('/students/me/gamification/privacy', { method: 'PATCH', body: { leaderboardOptOut: !out } })} success="Preference saved." onDone={() => { privacy.reload(); mine.reload(); }}>{out ? 'Show me in rankings' : 'Hide me from rankings'}</ActionButton></>)}</Async>
        </Card>
      </div>
    </div>
  );
}
