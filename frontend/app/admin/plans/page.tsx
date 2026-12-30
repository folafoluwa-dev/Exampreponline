'use client';
import { api } from '@/lib/api';
import { label, money } from '@/lib/format';
import { ActionButton, Alert, Badge, PageHeader } from '@/components/ui';
import { Resource } from '@/components/resource';
import { Field } from '@/components/form';
import { interval, planFeatures } from '@/components/catalog';
const P = '/admin/plans';
const fields: Field[] = [
  { name: 'name', label: 'Name', required: true }, { name: 'slug', label: 'Slug', required: true }, { name: 'price', label: 'Price', type: 'number', required: true, min: 0 }, { name: 'currency', label: 'Currency', required: true, default: 'NGN', maxLength: 3 },
  { name: 'billingInterval', label: 'Billing interval', type: 'select', required: true, options: ['MONTHLY', 'QUARTERLY', 'SEMI_ANNUAL', 'YEARLY', 'ANNUAL', 'ONE_TIME'].map((s) => [s, label(s)]) }, { name: 'intervalCount', label: 'Interval count', type: 'number', min: 1 }, { name: 'trialDays', label: 'Trial days', type: 'number', min: 0 }, { name: 'sortOrder', label: 'Sort order', type: 'number' },
  { name: 'description', label: 'Description', type: 'textarea' }, { name: 'features', label: 'Features (JSON array)', type: 'json', default: [], hint: '[{ "featureKey": "advanced_analytics", "isEnabled": true, "limitValue": null, "isUnlimited": false }]' },
  { name: 'isActive', label: 'Active', type: 'checkbox', default: true }, { name: 'isPublic', label: 'Publicly listed', type: 'checkbox', default: true },
];
export default function Plans() {
  return (
    <>
      <PageHeader title="Plans" />
      <Alert tone="warn">Changes affect new subscribers. Existing subscriptions keep the price recorded when they started.</Alert>
      <Resource list={P} noun="Plan" createPath={P} createFields={fields} updatePath={(r: any) => `${P}/${r.id}`} fetchOne={(r: any) => `${P}/${r.id}`}
        initial={(r: any) => ({ ...r, features: planFeatures(r).map(({ featureKey, isEnabled, limitValue, isUnlimited, config }: any) => ({ featureKey, isEnabled, limitValue, isUnlimited, ...(config ? { config } : {}) })) })}
        filters={[{ name: 'search', label: 'Search' }, { name: 'isActive', label: 'Active', options: [['true', 'Active'], ['false', 'Inactive']] }]}
        columns={[{ header: 'Plan', cell: (r: any) => <strong>{r.name}</strong> }, { header: 'Price', cell: (r: any) => `${money(r.price, r.currency)} ${interval(r)}` }, { header: 'Features', cell: (r: any) => planFeatures(r).filter((f) => f.isEnabled).map((f) => label(f.featureKey)).join(', ') || '—' }, { header: 'Subscribers', cell: (r: any) => r.subscriptionCount ?? '—' }, { header: 'Status', cell: (r: any) => <Badge value={r.isActive ? 'Active' : 'Inactive'} tone={r.isActive ? 'ok' : 'warn'} /> }]}
        rowActions={(r: any, reload: any) => <ActionButton confirm={r.isActive ? 'Deactivate this plan? New subscriptions stop.' : 'Activate this plan?'} run={() => api(`${P}/${r.id}/status`, { method: 'PATCH', body: { isActive: !r.isActive } })} success="Status updated." onDone={reload}>{r.isActive ? 'Deactivate' : 'Activate'}</ActionButton>}
        remove={{ label: 'Delete', confirm: 'Delete this plan? Existing subscriptions are not affected.', path: (r: any) => `${P}/${r.id}` }} />
    </>
  );
}
