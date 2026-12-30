'use client';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { AccountSettings } from '@/components/account';
import { Button, Card } from '@/components/ui';
import { Form } from '@/components/form';
export default function Settings() {
  const { user, reload } = useAuth();
  return (
    <AccountSettings>
      <Card title="Account details">
        <Form initial={user} fields={[{ name: 'firstName', label: 'First name', required: true }, { name: 'lastName', label: 'Last name', required: true }, { name: 'phone', label: 'Phone', type: 'tel' }]} success="Saved." onSubmit={async (v: any) => { await api('/users/me', { method: 'PATCH', body: v }); await reload(); }} />
        <p style={{ marginTop: 14 }}><Button variant="secondary" href="/teacher/profile">Edit public profile</Button></p>
      </Card>
    </AccountSettings>
  );
}
