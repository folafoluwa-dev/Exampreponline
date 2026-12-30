'use client';
import { api } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { useAuth } from '@/lib/auth';
import { fmtDate, initials } from '@/lib/format';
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
              <Card title="Account"><div className="person"><span className="avatar lg">{initials(`${u.firstName} ${u.lastName}`)}</span><div><strong>{u.email}</strong><div>{u.status ? <Badge value={u.status} /> : null}</div></div></div><p className="muted">Member since {fmtDate(u.createdAt)}</p></Card>
              <Unavailable title="Profile photo and academic details" reason="Saving a profile photo, school or target course is not supported yet." needs={['PATCH /users/me { avatarMediaId }', 'academic profile fields on /users/me']} />
            </div>
          </div>
        )}
      </Async>
    </>
  );
}
