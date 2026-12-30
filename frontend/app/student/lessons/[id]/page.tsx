'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { api } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { fmtDate, money, safeUrl } from '@/lib/format';
import { ActionButton, Alert, Async, Badge, Button, Card, PageHeader, useToast } from '@/components/ui';
import { Form } from '@/components/form';
import { PaymentReturn, goToCheckout } from '@/components/account';
import { OPEN } from '@/components/bookings';
import { teacherOf } from '@/components/catalog';
export default function Booking() {
  const { id } = useParams<{ id: string }>();
  const q = useApi(`/bookings/${id}`);
  const lesson = useApi(q.data ? `/lessons/${q.data.lessonId}` : null);
  const toast = useToast();
  const l = lesson.data;
  return (
    <div className="stack">
      <PageHeader title={l?.title || 'Lesson booking'} crumbs={[['My lessons', '/student/lessons'], ['Booking']]} />
      <PaymentReturn onVerified={q.reload} />
      <Async q={q}>
        {(b: any) => {
          const open = OPEN.includes(b.status);
          const owes = b.status === 'PENDING_PAYMENT';
          const meeting = ['CONFIRMED', 'RESCHEDULED'].includes(b.status) ? safeUrl(b.meetingUrl) : null;
          const t = l ? teacherOf(l) : null;
          return (
            <div className="grid-main">
              <div className="stack">
                <Card title="Booking">
                  <ul className="list">
                    <li><span className="muted">Status</span><Badge value={b.status} /></li>
                    <li><span className="muted">Starts</span><strong>{fmtDate(b.scheduledStartAt, true)}</strong></li>
                    <li><span className="muted">Ends</span><strong>{fmtDate(b.scheduledEndAt, true)}</strong></li>
                    <li><span className="muted">Teacher</span>{t?.id ? <Link href={`/teachers/${t.id}`}>{t.name || 'View profile'}</Link> : <span>—</span>}</li>
                    <li><span className="muted">Price</span><strong>{money(b.priceSnapshot, b.currency)}</strong></li>
                    <li><span className="muted">Payment</span><Badge value={b.paymentStatus} /></li>
                    {b.studentNotes ? <li><span className="muted">Your notes</span><span>{b.studentNotes}</span></li> : null}
                    {b.cancellationReason ? <li><span className="muted">Reason</span><span>{b.cancellationReason}</span></li> : null}
                  </ul>
                </Card>
                <Card title="Joining the lesson">
                  {meeting ? <><p><a className="btn btn-primary" href={meeting} target="_blank" rel="noopener noreferrer">Join lesson</a></p>{b.meetingPasscode ? <p>Passcode: <code>{b.meetingPasscode}</code></p> : null}</> : <p className="muted">The meeting link appears here once the booking is confirmed and the teacher adds it.</p>}
                </Card>
                {b.status === 'COMPLETED' ? <Card title="Review this lesson"><Form fields={[{ name: 'rating', label: 'Rating (1 to 5)', type: 'number', required: true, min: 1, max: 5 }, { name: 'comment', label: 'Comment', type: 'textarea' }]} submitLabel="Submit review" success="Thank you. Your review was submitted." resetOnSuccess onSubmit={(v: any) => api(`/lessons/${b.lessonId}/reviews`, { method: 'POST', body: { bookingId: b.id, ...v } })} /></Card> : null}
              </div>
              <div className="stack">
                {owes ? (
                  <Card title="Payment required">
                    <p>This booking is not confirmed until the server verifies your payment.{b.paymentExpiresAt ? ` Pay before ${fmtDate(b.paymentExpiresAt, true)}.` : ''}</p>
                    <ActionButton size="md" variant="primary" success="Payment started." run={async () => { const r = await api('/payments/initialize', { method: 'POST', body: { lessonBookingId: b.id } }); if (!goToCheckout(r)) toast('No checkout page was returned. Check Payments for the status.', 'bad'); }} onDone={q.reload}>Pay {money(b.priceSnapshot, b.currency)}</ActionButton>
                  </Card>
                ) : null}
                {open ? (
                  <>
                    <Card title="Reschedule">{l?.allowRescheduling === false ? <Alert tone="warn">This lesson cannot be rescheduled.</Alert> : <Form fields={[{ name: 'scheduledStartAt', label: 'New start time', type: 'datetime', required: true, full: true, hint: l?.reschedulingDeadlineHours ? `Must be changed at least ${l.reschedulingDeadlineHours} hours ahead.` : undefined }]} submitLabel="Reschedule" success="Reschedule request sent." onSubmit={(v: any) => api(`/bookings/${b.id}/reschedule`, { method: 'POST', body: v })} onSuccess={q.reload} />}</Card>
                    <Card title="Cancel booking"><p className="muted">{l?.cancellationDeadlineHours ? `Cancellation closes ${l.cancellationDeadlineHours} hours before the lesson.` : 'Cancellation rules are applied by the server.'}</p><ActionButton variant="danger" confirm="Cancel this booking?" reason="Reason" run={(reason: string) => api(`/bookings/${b.id}/cancel`, { method: 'POST', body: reason ? { reason } : {} })} success="Booking cancelled." onDone={q.reload}>Cancel booking</ActionButton></Card>
                  </>
                ) : null}
              </div>
            </div>
          );
        }}
      </Async>
    </div>
  );
}
