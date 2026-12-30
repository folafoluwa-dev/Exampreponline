'use client';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useEffect } from 'react';
import { AuthShell } from '@/components/shell';
import { Form } from '@/components/form';
import { api, setCsrf } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { homeFor, safeNext } from '@/lib/format';
export default function Login() {
  const { user, reload } = useAuth();
  const router = useRouter();
  const next = safeNext(useSearchParams().get('next'));
  useEffect(() => { if (user) router.replace(next || homeFor(user.role)); }, [user]);
  return (
    <AuthShell title="Welcome back" subtitle="Sign in to continue preparing." footer={<>New here? <Link href="/register">Create a student account</Link> · <Link href="/register/teacher">Teach with us</Link><br /><Link href="/verify-email">Need a new verification email?</Link></>}>
      <Form
        fields={[{ name: 'email', label: 'Email address', type: 'email', required: true, autoComplete: 'email', full: true }, { name: 'password', label: 'Password', type: 'password', required: true, autoComplete: 'current-password', full: true }]}
        submitLabel="Sign in"
        secondary={<Link href="/forgot-password">Forgot password?</Link>}
        onSubmit={async (v: any) => { const r = await api('/auth/login', { method: 'POST', body: v }); setCsrf(r?.csrfToken); const me = await reload(); if (!me) throw new Error('Signed in, but the session cookie was not accepted. Check the API proxy and cookie settings.'); }}
      />
    </AuthShell>
  );
}
