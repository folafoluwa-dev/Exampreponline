'use client';
import { Badge, PageHeader } from '@/components/ui';
import { Resource } from '@/components/resource';
import { Field } from '@/components/form';
const B = '/admin/gamification/badges';
const fields: Field[] = [{ name: 'name', label: 'Name', required: true }, { name: 'slug', label: 'Slug' }, { name: 'description', label: 'Description', type: 'textarea', nullable: true }, { name: 'criteria', label: 'Criteria (JSON)', type: 'json', required: true, hint: 'Criteria are evaluated by the server. See BadgeCriteriaDto in Swagger for the accepted shape.' }, { name: 'isActive', label: 'Active', type: 'checkbox', default: true }];
export default function Badges() {
  return (
    <>
      <PageHeader title="Badges" subtitle="Badges are awarded automatically; they cannot be assigned by hand." />
      <Resource list={B} paged={false} search noun="Badge" createPath={B} createFields={fields} updatePath={(r: any) => `${B}/${r.id}`} filters={[{ name: 'isActive', label: 'Status', options: [['true', 'Active'], ['false', 'Inactive']] }]}
        columns={[{ header: 'Name', cell: (r: any) => <strong>{r.name}</strong> }, { header: 'Criteria', cell: (r: any) => <code>{r.criteria ? JSON.stringify(r.criteria) : '—'}</code> }, { header: 'Awards', cell: (r: any) => r.awardCount ?? r._count?.awards ?? r._count?.userBadges ?? '—' }, { header: 'Status', cell: (r: any) => <Badge value={r.isActive === false ? 'Inactive' : 'Active'} tone={r.isActive === false ? 'warn' : 'ok'} /> }]}
        remove={{ label: 'Deactivate', confirm: 'Deactivate this badge? Past awards are kept.', path: (r: any) => `${B}/${r.id}`, when: (r: any) => r.isActive !== false }} />
    </>
  );
}
