'use client';
import { api } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { asList } from '@/lib/format';
import { ActionButton, Async, Card, Empty, PageHeader, RecordView } from '@/components/ui';
import { LeaderboardView } from '@/components/catalog';
import { Form } from '@/components/form';
const G = '/admin/gamification';
export default function Leaderboards() {
  const config = useApi(`${G}/config/leaderboard`);
  const snapshots = useApi(`${G}/leaderboards`);
  return (
    <div className="stack">
      <PageHeader title="Leaderboards" subtitle="Scores are computed by the server and cannot be edited here." actions={<ActionButton size="md" confirm="Recalculate all leaderboard snapshots?" run={() => api(`${G}/leaderboards/recalculate`, { method: 'POST', body: {} })} success="Recalculated." onDone={snapshots.reload}>Recalculate</ActionButton>} />
      <Card title="Settings"><Async q={config}>{(c: any) => <Form initial={c} fields={[{ name: 'enabled', label: 'Leaderboards enabled', type: 'checkbox' }, { name: 'publicChallengeLeaderboards', label: 'Public challenge leaderboards', type: 'checkbox' }, { name: 'defaultLimit', label: 'Default page size', type: 'number', min: 1 }, { name: 'maxLimit', label: 'Maximum page size', type: 'number', min: 1 }, { name: 'minPointsToAppear', label: 'Minimum points to appear', type: 'number', min: 0 }]} success="Settings saved." onSubmit={(v: any) => api(`${G}/config/leaderboard`, { method: 'PATCH', body: v })} />}</Async></Card>
      <h2>Current rankings</h2>
      <LeaderboardView />
      <Card title="Saved snapshots"><Async q={snapshots} isEmpty={(d: any) => !asList(d).length} empty={<Empty title="No snapshots" />}>{(d: any) => <div className="stack">{asList(d).slice(0, 20).map((s, i) => <RecordView key={s.id || i} record={s} omit={['entries']} />)}</div>}</Async></Card>
    </div>
  );
}
