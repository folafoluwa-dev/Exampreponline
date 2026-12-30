import { PageHeader, Unavailable, Button } from '@/components/ui';
export default function AuditLogs() {
  return (
    <>
      <PageHeader title="Audit logs" />
      <Unavailable title="Audit logs are not available yet" reason="The platform does not expose an audit trail, so no activity is shown. The points ledger is the only audited record available, under Settings." needs={['GET /admin/audit-logs?page&limit&actorId&action&from&to → { data: [{ id, actor, action, targetType, targetId, createdAt }], meta }']}>
        <Button variant="secondary" href="/admin/settings">Open settings</Button>
      </Unavailable>
    </>
  );
}
