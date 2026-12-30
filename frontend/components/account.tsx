'use client';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, setCsrf } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { useAuth } from '@/lib/auth';
import { asList, fmtDate } from '@/lib/format';
import { ActionButton, Alert, Async, Badge, Button, Card, Empty, PageHeader, Unavailable, useToast } from './ui';
import { Form } from './form';

export function Notifications() {
  return (
    <>
      <PageHeader title="Notifications" />
      <Unavailable title="In-app notifications are not available yet" reason="The platform does not currently provide a notification feed, so there is nothing to show or mark as read. Booking and payment statuses are shown on their own pages."
        needs={['GET /notifications?page&limit → { data: [{ id, title, body, href, readAt, createdAt }], meta }', 'PATCH /notifications/:id/read', 'POST /notifications/read-all']} />
    </>
  );
}

export function AccountSettings({ children }: { children?: any }) {
  const { reload } = useAuth();
  const router = useRouter();
  const sessions = useApi('/users/me/sessions');
  const signedOut = async () => { setCsrf(''); await reload(); router.replace('/login'); };
  return (
    <>
      <PageHeader title="Settings" subtitle="Security and account preferences." />
      <div className="grid-2">
        <div className="stack">
          <Card title="Change password">
            <p className="muted">Changing your password signs you out on every device.</p>
            <Form fields={[{ name: 'currentPassword', label: 'Current password', type: 'password', required: true, autoComplete: 'current-password', full: true }, { name: 'newPassword', label: 'New password', type: 'password', required: true, minLength: 8, autoComplete: 'new-password' }, { name: 'confirm', label: 'Confirm new password', type: 'password', required: true, match: 'newPassword', autoComplete: 'new-password' }]}
              submitLabel="Change password" onSubmit={async (v: any) => { await api('/auth/change-password', { method: 'PATCH', body: v }); await signedOut(); }} />
          </Card>
          {children}
          <Card title="Notification preferences"><Unavailable title="Not available yet" reason="There are no notification preferences to save yet." needs={['GET/PATCH /users/me/notification-preferences']} /></Card>
        </div>
        <div className="stack">
          <Card title="Active sessions">
            <Async q={sessions} isEmpty={(d: any) => !asList(d).length} empty={<Empty title="No sessions listed" />}>
              {(d: any) => <ul className="list">{asList(d).map((s) => (
                <li key={s.id}><div className="grow"><strong>{s.userAgent || 'Unknown device'}</strong><small>{s.ipAddress || ''} · last used {fmtDate(s.lastUsedAt || s.createdAt, true)}</small></div>
                  {s.current ? <Badge value="This device" /> : <ActionButton confirm="Sign this device out?" variant="danger" run={() => api(`/users/me/sessions/${s.id}`, { method: 'DELETE' })} success="Session revoked." onDone={sessions.reload}>Revoke</ActionButton>}</li>
              ))}</ul>}
            </Async>
          </Card>
          <Card title="Delete account">
            <p className="muted">This deletes your account and signs you out everywhere. It cannot be undone from here.</p>
            <ActionButton variant="danger" title="Delete your account?" confirm="Your account will be deleted and all sessions revoked. This cannot be undone from this site." run={async () => { await api('/users/me', { method: 'DELETE' }); await signedOut(); }} success="Account deleted.">Delete my account</ActionButton>
          </Card>
        </div>
      </div>
    </>
  );
}

/** Checkout providers send the user back with a reference. Only the server's verification counts. */
export function PaymentReturn({ onVerified }: { onVerified?: () => void }) {
  const [state, setState] = useState<any>(null);
  const [reference, setReference] = useState('');
  const started = useRef(false);
  const verify = async (ref: string) => {
    setState({ busy: true });
    try { const r = await api('/payments/verify', { method: 'POST', body: { reference: ref } }); setState({ result: r }); onVerified?.(); }
    catch (e: any) { setState({ error: e.message }); }
  };
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const ref = p.get('reference') || p.get('trxref') || p.get('tx_ref');
    if (ref && !started.current) { started.current = true; setReference(ref); verify(ref); }
  }, []);
  if (!state) return null;
  if (state.busy) return <Alert>Checking your payment with the provider…</Alert>;
  const ok = state.result?.verified && (state.result?.payment?.status || state.result?.providerStatus) === 'SUCCESSFUL';
  return (
    <Alert tone={ok ? 'ok' : 'warn'}>
      {ok ? `Payment ${reference} has been verified.` : state.error ? `We could not verify payment ${reference}: ${state.error}` : `Payment ${reference} is not confirmed yet. Do not pay again; check back shortly.`}
      {!ok ? <> <Button size="sm" variant="secondary" onClick={() => verify(reference)}>Check again</Button></> : null}
    </Alert>
  );
}

/** Sends the browser to the provider checkout returned by the server. */
export function goToCheckout(res: any): boolean {
  const url = res?.authorizationUrl;
  if (typeof url === 'string' && /^https:\/\//i.test(url)) { window.location.assign(url); return true; }
  return false;
}
