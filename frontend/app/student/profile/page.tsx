'use client';
import { api } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { useAuth } from '@/lib/auth';
import { fmtDate } from '@/lib/format';
import { Avatar, AvatarEditor } from '@/components/avatar';
import { Async, Badge, Card, PageHeader, Unavailable } from '@/components/ui';
import { Form } from '@/components/form';
export default function Profile() {
  const q = useApi('/users/me');
  const { reload } = useAuth();
  return (
    <>
      <PageHeader title="Profile" />
      <Async q={q}>
        {(u: any) => (
          <div className="grid-main">
            <Card title="Personal details">
              <Form initial={u} fields={[{ name: 'firstName', label: 'First name', required: true }, { name: 'lastName', label: 'Last name', required: true }, { name: 'phone', label: 'Phone', type: 'tel' }]} success="Profile saved."
                onSubmit={async (v: any) => { await api('/users/me', { method: 'PATCH', body: v }); await reload(); }} />
            </Card>
            <div className="stack">
              <Card title="Account"><div className="person"><Avatar name={u.firstName + ' ' + u.lastName} src={u.avatarUrl} lg /><div><strong>{u.email}</strong><div>{u.status ? <Badge value={u.status} /> : null}</div></div></div><p className="muted">Member since {fmtDate(u.createdAt)}</p></Card>
              <Card title="Profile photo"><AvatarEditor /></Card>
              <Unavailable title="Academic details" reason="Academic profile editing is not supported yet." needs={['academic profile fields on /users/me']} />
            </div>
          </div>
        )}
      </Async>
    </>
  );
}
