'use client';
import Link from 'next/link';
import { AuthShell } from '@/components/shell';
import { Form } from '@/components/form';
import { api } from '@/lib/api';
export default function Forgot() {
  return (
    <AuthShell title="Reset your password" subtitle="Enter the email address on your account." footer={<Link href="/login">Back to sign in</Link>}>
      <Form fields={[{ name: 'email', label: 'Email address', type: 'email', required: true, autoComplete: 'email', full: true }]} submitLabel="Send reset link" resetOnSuccess
        success="If an account exists for that address, a reset link is on its way." onSubmit={(v: any) => api('/auth/forgot-password', { method: 'POST', body: v })} />
    </AuthShell>
  );
}
