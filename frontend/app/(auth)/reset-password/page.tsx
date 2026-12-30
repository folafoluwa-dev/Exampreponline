'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { AuthShell } from '@/components/shell';
import { Form } from '@/components/form';
import { Alert, Button } from '@/components/ui';
import { api } from '@/lib/api';
/* The API has no separate "check token" call, so the token is validated when the new password is submitted. */
export default function Reset() {
  const token = useSearchParams().get('token');
  const [done, setDone] = useState(false);
  return (
    <AuthShell title="Choose a new password" footer={<Link href="/forgot-password">Request a new reset link</Link>}>
      {done ? (<><Alert tone="ok">Your password has been changed.</Alert><Button href="/login">Sign in</Button></>)
        : !token ? <Alert tone="bad">This reset link is missing its token. Request a new link.</Alert> : (
          <Form fields={[{ name: 'newPassword', label: 'New password', type: 'password', required: true, minLength: 8, autoComplete: 'new-password', full: true, hint: 'At least 8 characters.' }, { name: 'confirm', label: 'Confirm new password', type: 'password', required: true, match: 'newPassword', autoComplete: 'new-password', full: true }]}
            submitLabel="Set new password" onSubmit={async (v: any) => { await api('/auth/reset-password', { method: 'POST', body: { token, newPassword: v.newPassword } }); setDone(true); }} />
        )}
    </AuthShell>
  );
}
