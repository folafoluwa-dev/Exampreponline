'use client';
import { useAuth } from '@/lib/auth';
import { Card, Empty, PageHeader, Table, Unavailable } from '@/components/ui';
/* Only identifiers named in the API reference are described. */
const DOCUMENTED: [string, string][] = [
  ['users:read', 'View users'], ['users:update', 'Edit user profiles'], ['users:assign_roles', 'Change roles'], ['users:update_status', 'Activate, suspend or disable users'], ['teachers:review', 'Decide teacher verification'],
  ['blog:read', 'View all articles'], ['blog:publish', 'Publish and schedule articles'], ['blog:archive', 'Restore archived articles'], ['blog:categories_manage', 'Manage categories'], ['blog:tags_manage', 'Manage tags'], ['blog:comments_moderate', 'Moderate comments'], ['blog:analytics_read', 'View article analytics'],
  ['questions:read', 'View unpublished questions and answers'], ['media:read', 'View private media'],
];
export default function Permissions() {
  const { user } = useAuth();
  const mine = new Set(user?.permissions || []);
  const rows = [...DOCUMENTED, ...[...mine].filter((p) => !DOCUMENTED.some(([k]) => k === p)).map((p) => [p, '—'] as [string, string])].map(([id, description]) => ({ id, description }));
  return (
    <div className="stack">
      <PageHeader title="Permissions" subtitle="The server enforces every permission; this page is for reference." />
      <Card title="Permission identifiers">
        <Table rows={rows} empty={<Empty />} columns={[{ header: 'Identifier', cell: (r: any) => <code>{r.id}</code> }, { header: 'Description', cell: (r: any) => r.description }, { header: 'You have it', cell: (r: any) => (mine.has(r.id) ? 'Yes' : 'No') }]} />
      </Card>
      <Unavailable title="Permission assignment is not available here" reason="Permissions can only be granted through staff roles on a user. The full permission catalogue is not exposed." needs={['GET /admin/permissions → [{ key, description }]', 'PUT /admin/roles/:slug/permissions']} />
    </div>
  );
}
