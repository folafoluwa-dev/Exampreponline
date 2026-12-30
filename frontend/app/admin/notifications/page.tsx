import { PageHeader, Unavailable } from '@/components/ui';
export default function Notifications() {
  return (
    <>
      <PageHeader title="Notification administration" />
      <Unavailable title="Announcements are not available yet" reason="The platform does not provide announcement or notification delivery, so nothing can be drafted, queued or sent from here." needs={['GET/POST /admin/announcements', 'PATCH /admin/announcements/:id', 'POST /admin/announcements/:id/send', 'delivery status field: DRAFT | QUEUED | SENT | FAILED']} />
    </>
  );
}
