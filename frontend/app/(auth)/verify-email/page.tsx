'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { AuthShell } from '@/components/shell';
import { Form } from '@/components/form';
import { Alert, Button, Loading } from '@/components/ui';
import { api } from '@/lib/api';
export default function VerifyEmail() {
  const params = useSearchParams();
  const token = params.get('token');
  const [state, setState] = useState<{ status: 'idle' | 'busy' | 'ok' | 'fail'; message?: string }>({ status: token ? 'busy' : 'idle' });
  const sent = useRef(false);
  useEffect(() => {
    if (!token || sent.current) return;
    sent.current = true; // one-time token: never submit twice
    api('/auth/verify-email', { method: 'POST', body: { token } })
      .then((r) => setState({ status: 'ok', message: r?.message }))
      .catch((e) => setState({ status: 'fail', message: e.message }));
  }, [token]);
  return (
    <AuthShell title="Email verification" footer={<Link href="/login">Back to sign in</Link>}>
      {state.status === 'busy' ? <Loading lines={1} text="Verifying your email" /> : null}
      {state.status === 'ok' ? (<><Alert tone="ok">{state.message || 'Your email is verified.'}</Alert><Button href="/login">Sign in</Button></>) : null}
      {state.status === 'fail' ? <Alert tone="bad">{state.message} The link may have expired or already been used.</Alert> : null}
      {state.status === 'idle' || state.status === 'fail' ? (
        <>
          <p>Send a new verification link:</p>
          <Form fields={[{ name: 'email', label: 'Email address', type: 'email', required: true, default: params.get('email') || '', full: true }]} submitLabel="Resend link" success="If that account needs verification, a new link has been sent." onSubmit={(v: any) => api('/auth/resend-verification', { method: 'POST', body: v })} />
        </>
      ) : null}
    </AuthShell>
  );
}
