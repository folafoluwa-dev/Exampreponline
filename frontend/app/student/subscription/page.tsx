'use client';
import { useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { api } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { asList, fmtDate, label, money } from '@/lib/format';
import { ActionButton, Alert, Async, Badge, Card, Empty, PageHeader, Table, useToast } from '@/components/ui';
import { PaymentReturn, goToCheckout } from '@/components/account';
import { PlanCards } from '@/components/catalog';
export default function Subscription() {
  const q = useApi('/subscriptions/current');
  const history = useApi('/subscriptions/history', { page: 1, limit: 20 });
  const wanted = useSearchParams().get('plan');
  const toast = useToast();
  const reload = () => { q.reload(); history.reload(); };
  const current = q.data?.current;
  const active = current && ['ACTIVE', 'PAST_DUE'].includes(current.status);
  async function choose(planId: string) {
    const r = active ? await api(`/subscriptions/${current.id}/change`, { method: 'POST', body: { planId } }) : await api('/subscriptions', { method: 'POST', body: { planId } });
    if (!goToCheckout(r)) { toast('Request recorded. Your status below is what the server reports.'); reload(); }
  }
  return (
    <div className="stack">
      <PageHeader title="Subscription" />
      <PaymentReturn onVerified={reload} />
      <Card title="Current plan">
        <Async q={q}>
          {(d: any) => d.current ? (
            <>
              <div className="row between"><h2>{d.current.plan?.name}</h2><Badge value={d.current.status} /></div>
              <p>{money(d.current.priceSnapshot, d.current.currency)} · period {fmtDate(d.current.currentPeriodStart)} – {fmtDate(d.current.currentPeriodEnd)}{d.entitlements?.daysRemaining != null ? ` · ${d.entitlements.daysRemaining} days left` : ''}</p>
              {d.current.cancelAtPeriodEnd ? <Alert tone="warn">This subscription ends at the close of the current period.</Alert> : null}
              <div className="tags">{(d.entitlements?.benefits || []).filter((b: any) => b.isEnabled).map((b: any) => <span key={b.featureKey} className="chip">{label(b.featureKey)}{b.isUnlimited ? ' (unlimited)' : b.limitValue != null ? `: ${b.limitValue}` : ''}</span>)}</div>
              {active ? <div className="row">
                {!d.current.cancelAtPeriodEnd ? <ActionButton confirm="Your access continues until the period ends, then stops." reason="Reason" run={(reason: string) => api(`/subscriptions/${d.current.id}/cancel`, { method: 'POST', body: { cancelAtPeriodEnd: true, reason } })} success="Cancellation scheduled." onDone={reload}>Cancel at period end</ActionButton> : null}
                <ActionButton variant="danger" confirm="Access ends immediately. Any refund is not automatic." run={() => api(`/subscriptions/${d.current.id}/cancel`, { method: 'POST', body: { cancelAtPeriodEnd: false } })} success="Subscription cancelled." onDone={reload}>Cancel now</ActionButton>
              </div> : null}
            </>
          ) : <Empty title="No subscription" text="You have free access. Choose a plan below to unlock more." />}
        </Async>
      </Card>
      <h2>Available plans</h2>
      <PlanCards action={(p: any) => current?.planId === p.id && active ? <Badge value="Your plan" tone="ok" /> : (
        <><ActionButton size="md" variant={wanted === p.id ? 'accent' : 'primary'} title={active ? 'Change plan?' : 'Choose this plan?'} confirm={p.isFree ? `Activate ${p.name}.` : `You will be taken to checkout for ${p.name} (${money(p.price, p.currency)}). It activates only after the payment is verified.`} run={() => choose(p.id)} success="Continuing…">{active ? 'Switch to this plan' : 'Choose plan'}</ActionButton></>
      )} />
      <Card title="Subscription history">
        <Async q={history}>{(d: any) => <Table rows={asList(d)} empty={<Empty title="No past subscriptions" />} columns={[{ header: 'Plan', cell: (s: any) => s.plan?.name || '—' }, { header: 'Status', cell: (s: any) => <Badge value={s.status} /> }, { header: 'Started', cell: (s: any) => fmtDate(s.startedAt) }, { header: 'Period ends', cell: (s: any) => fmtDate(s.currentPeriodEnd) }, { header: 'Price', cell: (s: any) => money(s.priceSnapshot, s.currency) }]} />}</Async>
      </Card>
    </div>
  );
}
