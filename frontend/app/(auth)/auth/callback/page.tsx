'use client';
import { AuthShell } from '@/components/shell';
import { Button, Loading, Alert } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { homeFor } from '@/lib/format';
/* No OAuth flow exists in the API. This page never reads provider codes; it only checks the current session. */
export default function Callback() {
  const { user, loading } = useAuth();
  return (
    <AuthShell title="Sign-in callback">
      {loading ? <Loading lines={1} /> : user ? (<><Alert tone="ok">You are signed in.</Alert><Button href={homeFor(user.role)}>Continue</Button></>) : (<><Alert tone="warn">Sign-in through outside providers is not supported. Please use your email and password.</Alert><Button href="/login">Go to sign in</Button></>)}
    </AuthShell>
  );
}
