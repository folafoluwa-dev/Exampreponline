'use client';
import { useState } from 'react';
import { useApi } from '@/lib/hooks';
import { asList, fmtDate, label, money } from '@/lib/format';
import { Async, Badge, Button, Card, Empty, Modal, PageHeader, Pagination, Table } from '@/components/ui';
import { Filters } from '@/components/form';
import { PaymentReturn } from '@/components/account';
function Receipt({ reference }: { reference: string }) {
  const q = useApi(`/payments/${reference}/receipt`);
  return (
    <Async q={q}>
      {(r: any) => (
        <>
          <p><strong>Receipt {r.receiptNumber}</strong><br />Issued {fmtDate(r.issuedAt, true)}<br />{r.customer ? `${r.customer.firstName} ${r.customer.lastName} · ${r.customer.email}` : null}</p>
          <ul className="list">{(r.lineItems || []).map((i: any, n: number) => <li key={n}><span>{i.description} × {i.quantity}</span><strong>{money(i.total, r.currency)}</strong></li>)}<li><strong>Total</strong><strong>{money(r.amount, r.currency)}</strong></li></ul>
          <p className="muted">Reference {r.reference} · {label(r.provider)} · {label(r.status)}</p>
          {r.refunds?.length ? <p>This payment has refunds recorded.</p> : null}
          <Button onClick={() => window.print()}>Print</Button>
        </>
      )}
    </Async>
  );
}
export default function Payments() {
  const [f, setF] = useState<any>({ page: 1 });
  const q = useApi('/payments', { ...f, limit: 10 });
  const [open, setOpen] = useState('');
  return (
    <>
      <PageHeader title="Payment history" subtitle="Statuses come from the server’s verification with the payment provider." />
      <PaymentReturn onVerified={q.reload} />
      <Card>
        <div className="toolbar"><Filters values={f} onChange={setF} fields={[{ name: 'status', label: 'Status', options: ['PENDING', 'PROCESSING', 'SUCCESSFUL', 'FAILED', 'CANCELLED', 'REFUNDED', 'PARTIALLY_REFUNDED'].map((s) => [s, label(s)]) }, { name: 'purpose', label: 'Purpose', options: [['SUBSCRIPTION', 'Subscription'], ['LESSON_BOOKING', 'Lesson']] }]} /></div>
        <Async q={q}>
          {(d: any) => (<>
            <Table rows={asList(d)} empty={<Empty title="No payments" />} columns={[
              { header: 'Date', cell: (p: any) => fmtDate(p.createdAt, true) },
              { header: 'Reference', cell: (p: any) => <span className="mono">{p.reference}</span> },
              { header: 'For', cell: (p: any) => label(p.purpose) },
              { header: 'Amount', cell: (p: any) => money(p.amount, p.currency) },
              { header: 'Status', cell: (p: any) => <Badge value={p.status} /> },
              { header: 'Receipt', cell: (p: any) => (p.receiptAvailable ? <Button size="sm" variant="secondary" onClick={() => setOpen(p.reference)}>View</Button> : '—') },
            ]} />
            <Pagination meta={d.meta} page={f.page} onPage={(page: number) => setF({ ...f, page })} />
          </>)}
        </Async>
      </Card>
      {open ? <Modal title="Receipt" onClose={() => setOpen('')}><Receipt reference={open} /></Modal> : null}
    </>
  );
}
