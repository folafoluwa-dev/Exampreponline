'use client';
import { useState } from 'react';
import { api } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { asList, fmtDate, label, money } from '@/lib/format';
import { ActionButton, Async, Badge, Button, Card, Empty, Modal, PageHeader, Pagination, RecordView, StatCard, Table } from '@/components/ui';
import { Filters, Form } from '@/components/form';
const S = '/admin/subscriptions';
const STATUSES = ['ACTIVE', 'PENDING', 'SUSPENDED', 'CANCELLED', 'FAILED', 'EXPIRED', 'PAST_DUE'].map((s) => [s, label(s)] as [string, string]);
function Detail({ id, onChange }: any) {
  const q = useApi(`${S}/${id}`);
  const done = () => { q.reload(); onChange(); };
  return (
    <Async q={q}>
      {(s: any) => (
        <div className="stack">
          <RecordView record={s} omit={['id', 'metadata', 'payments', 'priceSnapshotMinor', 'providerCustomerCode', 'providerSubscriptionCode']} />
          <Card title="Change status"><Form initial={{ status: s.status }} fields={[{ name: 'status', label: 'Status', type: 'select', required: true, options: STATUSES }, { name: 'reason', label: 'Reason', required: true }]} submitLabel="Update status" success="Status updated." onSubmit={(v: any) => { if (!window.confirm('Changing status changes this student’s access. Continue?')) throw new Error('Cancelled.'); return api(`${S}/${id}/status`, { method: 'PATCH', body: v }); }} onSuccess={done} /></Card>
          <div className="row"><ActionButton confirm="Cancel at the end of the current period?" reason="Reason" run={(reason: string) => api(`${S}/${id}/cancel`, { method: 'POST', body: { reason, cancelAtPeriodEnd: true } })} success="Cancellation scheduled." onDone={done}>Cancel at period end</ActionButton>
            <ActionButton variant="danger" confirm="Cancel immediately? Access ends now." reason="Reason" run={(reason: string) => api(`${S}/${id}/cancel`, { method: 'POST', body: { reason, cancelAtPeriodEnd: false } })} success="Cancelled." onDone={done}>Cancel now</ActionButton></div>
        </div>
      )}
    </Async>
  );
}
export default function Subscriptions() {
  const [f, setF] = useState<any>({ page: 1 });
  const q = useApi(S, { ...f, limit: 15 });
  const stats = useApi(`${S}/stats`);
  const [open, setOpen] = useState('');
  return (
    <div className="stack">
      <PageHeader title="Subscriptions" actions={<ActionButton size="md" confirm="Expire all subscriptions whose paid and grace periods have ended?" run={() => api(`${S}/expire-due`, { method: 'POST' })} success="Due subscriptions expired." onDone={() => { q.reload(); stats.reload(); }}>Expire due</ActionButton>} />
      {stats.data ? <div className="stats"><StatCard label="Total" value={stats.data.totalSubscriptions} /><StatCard label="Active" value={stats.data.activeSubscriptions} tone="green" />{(stats.data.subscriptionRevenue || []).map((r: any) => <StatCard key={r.currency} label={`Gross (${r.currency})`} value={money(r.grossAmount, r.currency)} hint={`${r.successfulPayments} payments`} tone="orange" />)}</div> : null}
      <Card>
        <div className="toolbar"><Filters values={f} onChange={setF} fields={[{ name: 'search', label: 'Search' }, { name: 'status', label: 'Status', options: STATUSES }]} /></div>
        <Async q={q}>{(d: any) => (<>
          <Table rows={asList(d)} empty={<Empty title="No subscriptions" />} columns={[{ header: 'Student', cell: (s: any) => s.user?.email || s.userId }, { header: 'Plan', cell: (s: any) => s.plan?.name || '—' }, { header: 'Status', cell: (s: any) => <Badge value={s.status} /> }, { header: 'Period ends', cell: (s: any) => fmtDate(s.currentPeriodEnd) }, { header: 'Open', cell: (s: any) => <Button size="sm" variant="secondary" onClick={() => setOpen(s.id)}>Details</Button> }]} />
          <Pagination meta={d.meta} page={f.page} onPage={(page: number) => setF({ ...f, page })} />
        </>)}</Async>
      </Card>
      {open ? <Modal wide title="Subscription" onClose={() => setOpen('')}><Detail id={open} onChange={q.reload} /></Modal> : null}
    </div>
  );
}
