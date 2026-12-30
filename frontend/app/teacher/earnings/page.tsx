import { Button, PageHeader, Unavailable } from '@/components/ui';
export default function Earnings() {
  return (
    <>
      <PageHeader title="Earnings" />
      <Unavailable title="Earnings and payouts are not available yet" reason="The platform does not yet give teachers access to earning or payout records. We do not estimate them from booking prices, because commission, refunds and holds would make the figure wrong. No payout should be assumed from anything on this site."
        needs={['GET /teachers/me/earnings?page&status → { data: [{ id, lessonBookingId, grossAmount, platformCommissionAmount, netAmount, currency, status, availableAt, paidAt }], meta }', 'GET /teachers/me/earnings/summary']}>
        <Button variant="secondary" href="/teacher/bookings">View bookings</Button>
      </Unavailable>
    </>
  );
}
