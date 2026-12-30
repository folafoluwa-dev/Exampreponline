'use client';
import { useState } from 'react';
import { useApi } from '@/lib/hooks';
import { asList } from '@/lib/format';
import { Badge, Modal, Button, PageHeader } from '@/components/ui';
import { Resource } from '@/components/resource';
import { Field } from '@/components/form';
const fields: Field[] = [{ name: 'name', label: 'Name', required: true }, { name: 'slug', label: 'Slug' }, { name: 'description', label: 'Description', type: 'textarea' }, { name: 'sortOrder', label: 'Sort order', type: 'number' }, { name: 'isActive', label: 'Active', type: 'checkbox', default: true }];
function Subjects({ type }: any) {
  const q = useApi('/subjects/admin', { examinationTypeId: type.id });
  const rows = asList(q.data);
  return rows.length ? <ul className="list">{rows.map((s) => <li key={s.id}>{s.name}</li>)}</ul> : <p className="muted">{q.loading ? 'Loading…' : q.error?.message || 'No subjects linked.'}</p>;
}
export default function Examinations() {
  const [open, setOpen] = useState<any>(null);
  return (
    <>
      <PageHeader title="Examination types" />
      <Resource list="/examination-types/admin" paged={false} search noun="Examination" createPath="/examination-types" createFields={fields} updatePath={(r: any) => `/examination-types/${r.id}`}
        columns={[{ header: 'Name', cell: (r: any) => <strong>{r.name}</strong> }, { header: 'Slug', cell: (r: any) => r.slug }, { header: 'Status', cell: (r: any) => <Badge value={r.isActive === false ? 'Inactive' : 'Active'} tone={r.isActive === false ? 'warn' : 'ok'} /> }]}
        rowActions={(r: any) => <Button size="sm" variant="ghost" onClick={() => setOpen(r)}>Subjects</Button>}
        remove={{ label: 'Deactivate', confirm: 'Deactivate this examination type? It will be hidden from students.', path: (r: any) => `/examination-types/${r.id}`, when: (r: any) => r.isActive !== false }} />
      {open ? <Modal title={`${open.name} subjects`} onClose={() => setOpen(null)}><Subjects type={open} /><p><Button variant="secondary" href="/admin/subjects">Manage subjects</Button></p></Modal> : null}
    </>
  );
}
