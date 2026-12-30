'use client';
import { useApi } from '@/lib/hooks';
import { label, money } from '@/lib/format';
import { Async, Button, Card, Empty, PageHeader, Table, Unavailable } from '@/components/ui';
export default function TeacherEarnings() {
  const q = useApi('/admin/payments/stats');
  return (
    <div className="stack">
      <PageHeader title="Teacher earnings" subtitle="Totals by status and currency, as reported by the payment statistics." />
      <Card>
        <Async q={q}>{(d: any) => <Table rows={(d.teacherEarnings || []).map((e: any) => ({ ...e, id: e.status + e.currency }))} empty={<Empty title="No earnings recorded" />} columns={[{ header: 'Status', cell: (e: any) => label(e.status) }, { header: 'Records', cell: (e: any) => e.count }, { header: 'Gross', cell: (e: any) => money(e.grossAmount, e.currency) }, { header: 'Commission', cell: (e: any) => money(e.platformCommissionAmount, e.currency) }, { header: 'Net', cell: (e: any) => money(e.netAmount, e.currency) }]} />}</Async>
        <p className="muted">An individual earning is shown inside its payment’s details.</p>
        <Button variant="secondary" href="/admin/payments">Open payments</Button>
      </Card>
      <Unavailable title="Earning records and payouts cannot be managed" reason="There is no list of individual earnings and no payout action. Nothing here marks money as paid." needs={['GET /admin/teacher-earnings?page&status&teacherId', 'POST /admin/teacher-earnings/payouts']} />
    </div>
  );
}
