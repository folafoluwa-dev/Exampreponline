'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { AuthShell } from './shell';
import { Form } from './form';
import { Alert, Button } from './ui';
import { api } from '@/lib/api';
import { safeNext } from '@/lib/format';

export function Register({ role }: { role: 'STUDENT' | 'TEACHER' }) {
  const [sent, setSent] = useState<{ email: string; message: string } | null>(null);
  const next = safeNext(useSearchParams().get('next'));
  const login = next ? `/login?next=${encodeURIComponent(next)}` : role === 'TEACHER' ? '/login?next=/teacher/verification' : '/login';
  const teacher = role === 'TEACHER';
  if (sent) {
    return (
      <AuthShell title="Check your email" subtitle={`We sent a verification link to ${sent.email}.`}>
        <Alert tone="ok">{sent.message || 'Account created.'}</Alert>
        <ol><li>Open the link to verify your email.</li><li>Sign in.</li>{teacher ? <li>Complete your profile and submit verification documents.</li> : <li>Choose your examination and start practising.</li>}</ol>
        <div className="row"><Button href={login}>Go to sign in</Button><Button variant="secondary" href={`/verify-email?email=${encodeURIComponent(sent.email)}`}>Resend link</Button></div>
      </AuthShell>
    );
  }
  return (
    <AuthShell title={teacher ? 'Apply to teach' : 'Create your student account'} subtitle={teacher ? 'Create an account, then submit your details for verification.' : 'It takes a minute. You will verify your email next.'}
      footer={<>Already registered? <Link href={login}>Sign in</Link> · {teacher ? <Link href="/register">I am a student</Link> : <Link href="/register/teacher">I am a teacher</Link>}<br />See our <Link href="/terms">terms</Link> and <Link href="/privacy-policy">privacy policy</Link>.</>}>
      {teacher ? <Alert>Your profile and lessons stay private until your identity and documents have been reviewed and approved. You will need your legal name, an identity document and supporting qualifications.</Alert> : null}
      <Form
        fields={[
          { name: 'firstName', label: 'First name', required: true, autoComplete: 'given-name' },
          { name: 'lastName', label: 'Last name', required: true, autoComplete: 'family-name' },
          { name: 'email', label: 'Email address', type: 'email', required: true, autoComplete: 'email', full: true },
          { name: 'phone', label: 'Phone (optional)', type: 'tel', autoComplete: 'tel', full: true },
          { name: 'password', label: 'Password', type: 'password', required: true, minLength: 8, autoComplete: 'new-password', hint: 'At least 8 characters.' },
          { name: 'confirm', label: 'Confirm password', type: 'password', required: true, match: 'password', autoComplete: 'new-password' },
        ]}
        submitLabel={teacher ? 'Create teacher account' : 'Create account'}
        onSubmit={async (v: any) => { const r = await api('/auth/register', { method: 'POST', body: { ...v, role } }); setSent({ email: v.email, message: r?.message }); }}
      />
    </AuthShell>
  );
}
