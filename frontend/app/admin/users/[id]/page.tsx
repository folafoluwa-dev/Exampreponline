'use client';
import { useParams } from 'next/navigation';
import { api } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { useAuth } from '@/lib/auth';
import { fmtDate, fullName, label } from '@/lib/format';
import { ActionButton, Alert, Async, Badge, Card, PageHeader } from '@/components/ui';
import { Form } from '@/components/form';
export default function UserDetail() {
  const { id } = useParams<{ id: string }>();
  const q = useApi(`/users/${id}`);
  const { user: me } = useAuth();
  const self = me?.id === id;
  const setStatus = (status: string) => () => api(`/users/${id}/status`, { method: 'PATCH', body: { status } });
  return (
    <Async q={q}>
      {(u: any) => (
        <div className="stack">
          <PageHeader title={fullName(u)} subtitle={u.email} crumbs={[['Users', '/admin/users'], [fullName(u)]]} actions={<><Badge value={u.role} /><Badge value={u.status} /></>} />
          {self ? <Alert tone="warn">This is your own account. Role and status changes are disabled here to prevent locking yourself out.</Alert> : null}
          <div className="grid-2">
            <Card title="Profile">
              <Form key={u.updatedAt} initial={u} fields={[{ name: 'firstName', label: 'First name', required: true }, { name: 'lastName', label: 'Last name', required: true }, { name: 'phone', label: 'Phone' }]} success="Profile updated." onSubmit={(v: any) => api(`/users/${id}`, { method: 'PATCH', body: v })} onSuccess={q.reload} />
            </Card>
            <Card title="Account">
              <ul className="list"><li><span className="muted">Joined</span><span>{fmtDate(u.createdAt, true)}</span></li><li><span className="muted">Email verified</span><span>{fmtDate(u.emailVerifiedAt, true)}</span></li><li><span className="muted">Last sign-in</span><span>{fmtDate(u.lastLoginAt, true)}</span></li></ul>
              {!self ? <div className="row">
                {u.status !== 'ACTIVE' ? <ActionButton confirm="Activate this account?" run={setStatus('ACTIVE')} success="Account activated." onDone={q.reload}>Activate</ActionButton> : null}
                {u.status !== 'SUSPENDED' ? <ActionButton variant="danger" confirm="Suspend this account? The user will lose access." run={setStatus('SUSPENDED')} success="Account suspended." onDone={q.reload}>Suspend</ActionButton> : null}
                {u.status !== 'DISABLED' ? <ActionButton variant="danger" confirm="Disable this account?" run={setStatus('DISABLED')} success="Account disabled." onDone={q.reload}>Disable</ActionButton> : null}
              </div> : null}
            </Card>
            {!self ? <Card title="Roles">
              <Alert tone="warn">Changing roles changes what this person can see and do.</Alert>
              <Form initial={{ role: u.role }} fields={[{ name: 'role', label: 'Base role', type: 'select', options: ['STUDENT', 'TEACHER', 'ADMIN'].map((s) => [s, label(s)]), required: true, full: true }, { name: 'staffRoleSlugs', label: 'Staff role slugs (one per line, leave blank to keep)', type: 'list' }]} submitLabel="Update roles" success="Roles updated."
                onSubmit={(v: any) => { if (!window.confirm(`Change roles for ${u.email}?`)) throw new Error('Cancelled. No change was made.'); return api(`/users/${id}/roles`, { method: 'PATCH', body: v }); }} onSuccess={q.reload} />
            </Card> : null}
            <Card title="Effective permissions">{u.permissions?.length ? <div className="tags">{u.permissions.map((p: string) => <span key={p} className="chip mono">{p}</span>)}</div> : <p className="muted">None beyond the base role.</p>}</Card>
            {u.role === 'TEACHER' ? <Card title="Teacher verification"><p className="muted">Review documents under Teachers. This records a direct decision on the account.</p>
              <div className="row"><ActionButton confirm="Mark this teacher as verified?" run={() => api(`/users/${id}/teacher-verification`, { method: 'PATCH', body: { status: 'VERIFIED' } })} success="Teacher verified." onDone={q.reload}>Verify</ActionButton>
                <ActionButton variant="danger" confirm="Reject verification?" reason="Rejection reason" run={(rejectionReason: string) => api(`/users/${id}/teacher-verification`, { method: 'PATCH', body: { status: 'REJECTED', rejectionReason } })} success="Verification rejected." onDone={q.reload}>Reject</ActionButton></div></Card> : null}
          </div>
        </div>
      )}
    </Async>
  );
}
