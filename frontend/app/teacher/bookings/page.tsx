'use client';
import { useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { api } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { asList, fmtDate, label, money } from '@/lib/format';
import { ActionButton, Alert, Async, Badge, Button, Card, Empty, Modal, PageHeader, Pagination, Table } from '@/components/ui';
import { Filters, Form } from '@/components/form';
import { LessonName, OPEN, when } from '@/components/bookings';
function Detail({ id, onChange }: { id: string; onChange: () => void }) {
  const q = useApi(`/teachers/me/bookings/${id}`);
  const base = `/teachers/me/bookings/${id}`;
  const done = () => { q.reload(); onChange(); };
  return (
    <Async q={q}>
      {(b: any) => (
        <div className="stack">
          <ul className="list">
            <li><span className="muted">Lesson</span><strong><LessonName own id={b.lessonId} /></strong></li>
            <li><span className="muted">When</span><span>{when(b)}</span></li>
            <li><span className="muted">Status</span><Badge value={b.status} /></li>
            <li><span className="muted">Payment</span><span><Badge value={b.paymentStatus} /> {money(b.priceSnapshot, b.currency)}</span></li>
            {b.studentNotes ? <li><span className="muted">Student notes</span><span>{b.studentNotes}</span></li> : null}
            {b.cancellationReason ? <li><span className="muted">Reason</span><span>{b.cancellationReason}</span></li> : null}
          </ul>
          <div className="row">
            {b.status === 'PENDING' ? <><ActionButton variant="primary" run={() => api(`${base}/decision`, { method: 'PATCH', body: { action: 'ACCEPT' } })} success="Booking accepted." onDone={done}>Accept</ActionButton><ActionButton variant="danger" confirm="Reject this request?" reason="Reason" run={(reason: string) => api(`${base}/decision`, { method: 'PATCH', body: { action: 'REJECT', reason } })} success="Booking rejected." onDone={done}>Reject</ActionButton></> : null}
            {['CONFIRMED', 'RESCHEDULED'].includes(b.status) ? <ActionButton confirm="Mark this lesson as completed?" run={() => api(`${base}/complete`, { method: 'PATCH' })} success="Marked completed." onDone={done}>Mark completed</ActionButton> : null}
            {OPEN.includes(b.status) && b.status !== 'PENDING' ? <ActionButton variant="danger" confirm="Cancel this booking?" reason="Reason" run={(reason: string) => api(`${base}/cancel`, { method: 'PATCH', body: reason ? { reason } : {} })} success="Booking cancelled." onDone={done}>Cancel booking</ActionButton> : null}
          </div>
          {['CONFIRMED', 'RESCHEDULED'].includes(b.status) ? <Form initial={b} fields={[{ name: 'meetingUrl', label: 'Meeting link', type: 'url', required: true, full: true }, { name: 'meetingPasscode', label: 'Passcode (optional)', full: true }]} submitLabel="Save meeting details" success="Meeting details saved." onSubmit={(v: any) => { if (!/^https?:\/\//i.test(v.meetingUrl)) throw new Error('Enter a full link starting with https://'); return api(`${base}/meeting`, { method: 'PATCH', body: v }); }} onSuccess={done} /> : null}
          <Alert>Rescheduling is requested by the student; there is no teacher reschedule action.</Alert>
        </div>
      )}
    </Async>
  );
}
export default function Bookings() {
  const [f, setF] = useState<any>({ page: 1 });
  const [open, setOpen] = useState(useSearchParams().get('open') || '');
  const q = useApi('/teachers/me/bookings', { ...f, limit: 10 });
  return (
    <>
      <PageHeader title="Bookings" />
      <Card>
        <div className="toolbar"><Filters values={f} onChange={setF} fields={[{ name: 'status', label: 'Status', options: ['PENDING', 'PENDING_PAYMENT', 'CONFIRMED', 'RESCHEDULED', 'COMPLETED', 'CANCELLED', 'REJECTED', 'REFUNDED', 'NO_SHOW'].map((s) => [s, label(s)]) }, { name: 'period', label: 'Period', options: [['UPCOMING', 'Upcoming'], ['PREVIOUS', 'Previous']] }]} /></div>
        <Async q={q}>
          {(d: any) => (<>
            <Table rows={asList(d)} empty={<Empty title="No bookings" />} columns={[
              { header: 'Lesson', cell: (b: any) => <LessonName own id={b.lessonId} /> }, { header: 'Schedule', cell: when }, { header: 'Status', cell: (b: any) => <Badge value={b.status} /> }, { header: 'Payment', cell: (b: any) => <Badge value={b.paymentStatus} /> },
              { header: 'Open', cell: (b: any) => <Button size="sm" variant="secondary" onClick={() => setOpen(b.id)}>Manage</Button> },
            ]} />
            <Pagination meta={d.meta} page={f.page} onPage={(page: number) => setF({ ...f, page })} />
          </>)}
        </Async>
      </Card>
      {open ? <Modal wide title="Booking details" onClose={() => setOpen('')}><Detail id={open} onChange={q.reload} /></Modal> : null}
    </>
  );
}
