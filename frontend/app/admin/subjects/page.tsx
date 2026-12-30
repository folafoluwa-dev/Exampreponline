'use client';
import { useTaxonomy } from '@/lib/taxonomy';
import { Badge, PageHeader } from '@/components/ui';
import { Resource } from '@/components/resource';
import { Field } from '@/components/form';
export default function Subjects() {
  const tax = useTaxonomy(true);
  const fields: Field[] = [{ name: 'name', label: 'Name', required: true }, { name: 'slug', label: 'Slug' }, { name: 'description', label: 'Description', type: 'textarea' }, { name: 'sortOrder', label: 'Sort order', type: 'number' }, { name: 'isActive', label: 'Active', type: 'checkbox', default: true }, { name: 'examinationTypeIds', label: 'Examinations', type: 'multi', options: tax.typeOptions }];
  const ids = (r: any) => (r.examinationTypes || []).map((x: any) => x.examinationTypeId || x.examinationType?.id || x.id);
  return (
    <>
      <PageHeader title="Subjects" />
      <Resource list="/subjects/admin" paged={false} search noun="Subject" filters={[{ name: 'examinationTypeId', label: 'Examination', options: tax.typeOptions }]}
        createPath="/subjects" createFields={fields} updatePath={(r: any) => `/subjects/${r.id}`} initial={(r: any) => ({ ...r, examinationTypeIds: ids(r) })}
        columns={[{ header: 'Name', cell: (r: any) => <strong>{r.name}</strong> }, { header: 'Examinations', cell: (r: any) => ids(r).map((i: string) => tax.typeName(i)).join(', ') || '—' }, { header: 'Status', cell: (r: any) => <Badge value={r.isActive === false ? 'Inactive' : 'Active'} tone={r.isActive === false ? 'warn' : 'ok'} /> }]}
        remove={{ label: 'Delete', confirm: 'Delete this subject? Linked content may be affected.', path: (r: any) => `/subjects/${r.id}` }} />
    </>
  );
}
