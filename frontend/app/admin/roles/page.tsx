import { Button, Card, PageHeader, Unavailable } from '@/components/ui';
const ROLES = [['STUDENT', 'Practises, takes examinations, books lessons and manages a subscription.'], ['TEACHER', 'Manages a teacher profile, lessons, availability and bookings.'], ['ADMIN', 'Administers the platform, limited by granted permissions.']];
export default function Roles() {
  return (
    <div className="stack">
      <PageHeader title="Roles" subtitle="Base roles are fixed. Staff roles are assigned per user by slug." />
      <div className="grid">{ROLES.map(([r, d]) => <Card key={r} title={r}><p className="muted">{d}</p></Card>)}</div>
      <Card title="Assign roles"><p>Open a user to change their base role or staff role slugs.</p><Button href="/admin/users">Choose a user</Button></Card>
      <Unavailable title="Staff roles cannot be listed or edited here" reason="The platform does not yet provide a list of staff roles or their permissions." needs={['GET /admin/roles → [{ slug, name, description, permissions[] }]', 'POST /admin/roles', 'PATCH /admin/roles/:slug']} />
    </div>
  );
}
