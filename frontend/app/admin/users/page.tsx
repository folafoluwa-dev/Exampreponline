'use client';
import { useState } from 'react';
import { api } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { asList, fmtDate, fullName, label } from '@/lib/format';
import { Async, Badge, Button, Card, Modal, PageHeader, Pagination, Table, useToast } from '@/components/ui';
import { Filters, Form } from '@/components/form';
export default function Users() {
  const [f, setF] = useState<any>({ page: 1 });
  const q = useApi('/users', { ...f, limit: 15 });
  const [adding, setAdding] = useState(false);
  const toast = useToast();
  return (
    <>
      <PageHeader title="Users" actions={<Button onClick={() => setAdding(true)}>New administrator</Button>} />
      <Card>
        <div className="toolbar"><Filters values={f} onChange={setF} fields={[{ name: 'search', label: 'Search name or email' }, { name: 'role', label: 'Role', options: ['STUDENT', 'TEACHER', 'ADMIN'].map((s) => [s, label(s)]) }, { name: 'status', label: 'Status', options: ['ACTIVE', 'PENDING_VERIFICATION', 'SUSPENDED', 'DISABLED'].map((s) => [s, label(s)]) }]} /></div>
        <Async q={q}>
          {(d: any) => (<>
            <Table rows={asList(d)} columns={[
              { header: 'Name', cell: (u: any) => <strong>{fullName(u)}</strong> }, { header: 'Email', cell: (u: any) => u.email }, { header: 'Role', cell: (u: any) => label(u.role) },
              { header: 'Status', cell: (u: any) => <Badge value={u.status} /> }, { header: 'Joined', cell: (u: any) => fmtDate(u.createdAt) },
              { header: 'Open', cell: (u: any) => <Button size="sm" variant="secondary" href={`/admin/users/${u.id}`}>Manage</Button> },
            ]} />
            <Pagination meta={d.meta} page={f.page} onPage={(page: number) => setF({ ...f, page })} />
          </>)}
        </Async>
      </Card>
      {adding ? (
        <Modal wide title="New administrator" onClose={() => setAdding(false)}>
          <Form fields={[{ name: 'firstName', label: 'First name', required: true }, { name: 'lastName', label: 'Last name', required: true }, { name: 'email', label: 'Email', type: 'email', required: true, full: true }, { name: 'password', label: 'Temporary password', type: 'password', required: true, minLength: 8, autoComplete: 'new-password', full: true }, { name: 'staffRoleSlugs', label: 'Staff role slugs (one per line)', type: 'list' }]}
            submitLabel="Create administrator" onSubmit={(v: any) => api('/users/admins', { method: 'POST', body: v })} onSuccess={() => { toast('Administrator created.'); setAdding(false); q.reload(); }} />
        </Modal>
      ) : null}
    </>
  );
}
