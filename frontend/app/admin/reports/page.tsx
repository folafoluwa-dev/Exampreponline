'use client';
import { useState } from 'react';
import { useApi } from '@/lib/hooks';
import { label, money } from '@/lib/format';
import { Async, Card, Empty, PageHeader, StatCard, Unavailable } from '@/components/ui';
import { Bars } from '@/components/charts';
import { Filters } from '@/components/form';
export default function Reports() {
  const [f, setF] = useState<any>({});
  const game = useApi('/admin/gamification/reports');
  const pay = useApi('/admin/payments/stats');
  const subs = useApi('/admin/subscriptions/stats');
  const blog = useApi('/admin/blog/analytics', { from: f.from, to: f.to, limit: 10 });
  const counts = (o: any) => Object.entries(o || {}).map(([name, v]: any) => ({ name: label(name), value: typeof v === 'number' ? v : v.count }));
  return (
    <div className="stack">
      <PageHeader title="Reports" subtitle="Current operational totals. Exports are not provided." />
      <Card title="Article readership">
        <div className="toolbar"><Filters values={f} onChange={setF} fields={[{ name: 'from', label: 'From', type: 'date' }, { name: 'to', label: 'To', type: 'date' }]} /></div>
        <Async q={blog}>{(d: any) => <><div className="stats"><StatCard label="Views" value={d.totalViews} /><StatCard label="Articles" value={d.totalPosts} tone="violet" /></div>{d.posts?.length ? <div style={{ marginTop: 16 }}><Bars unit="" items={d.posts.map((p: any) => ({ name: p.title || p.post?.title || p.postId, value: Number(p.views ?? p.viewCount ?? p._count?.views ?? 0) }))} /></div> : null}</>}</Async>
      </Card>
      <div className="grid-2">
        <Card title="Payments by status"><Async q={pay}>{(d: any) => counts(d.payments?.byStatus).length ? <Bars unit="" items={counts(d.payments.byStatus)} /> : <Empty />}</Async></Card>
        <Card title="Subscriptions by status"><Async q={subs}>{(d: any) => counts(d.byStatus).length ? <Bars unit="" items={counts(d.byStatus)} /> : <Empty />}</Async></Card>
        <Card title="Refunds"><Async q={pay}>{(d: any) => d.refunds?.successfulVolume?.length ? <ul className="list">{d.refunds.successfulVolume.map((r: any) => <li key={r.currency}><span>{r.count} refunded</span><strong>{money(r.amount, r.currency)}</strong></li>)}</ul> : <Empty title="No refunds" />}</Async></Card>
        <Card title="Engagement"><Async q={game}>{(d: any) => <ul className="list">{Object.entries(d.totals || {}).map(([k, v]: any) => <li key={k}><span>{label(k.replace(/([A-Z])/g, ' $1'))}</span><strong>{v}</strong></li>)}</ul>}</Async></Card>
      </div>
      <Unavailable title="Learning and usage reports are not available" reason="There are no platform-wide examination, user-growth or export reports yet." needs={['GET /admin/reports/examinations?from&to', 'GET /admin/reports/users?from&to', 'GET /admin/reports/:name/export']} />
    </div>
  );
}
