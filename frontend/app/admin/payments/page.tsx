'use client';
import { useState } from 'react';
import { api } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { asList, fmtDate, label, money } from '@/lib/format';
import { ActionButton, Async, Badge, Button, Card, Empty, Modal, PageHeader, Pagination, RecordView, Table } from '@/components/ui';
import { Filters, Form } from '@/components/form';
const P = '/admin/payments';
function Detail({ reference, onChange }: any) {
  const q = useApi(`${P}/${reference}`);
  const done = () => { q.reload(); onChange(); };
  return (
    <Async q={q}>
      {(p: any) => (
        <div className="stack">
          <div className="row"><Badge value={p.status} /><Badge value={p.verificationStatus} /></div>
          <RecordView record={p} omit={['id', 'metadata', 'webhookEvents', 'amountMinor', 'status', 'verificationStatus']} />
          <div className="row"><ActionButton run={() => api(`${P}/${reference}/verify`, { method: 'POST' })} success="Checked with the provider. See the status above." onDone={done}>Verify with provider</ActionButton></div>
          {['SUCCESSFUL', 'PARTIALLY_REFUNDED'].includes(p.status) ? (
            <Card title="Refund">
              <Form fields={[{ name: 'amount', label: `Amount (${p.currency}, blank for full)`, type: 'number', min: 0.01, max: p.amount }, { name: 'reason', label: 'Reason', required: true }]} submitLabel="Request refund" success="Refund requested. It is complete only when the provider confirms it."
                onSubmit={(v: any) => { if (!window.confirm(`Refund ${v.amount ? money(v.amount, p.currency) : 'the full amount'} for ${p.reference}?`)) throw new Error('Cancelled. No refund was requested.'); return api(`${P}/${reference}/refund`, { method: 'POST', body: v }); }} onSuccess={done} />
            </Card>
          ) : null}
        </div>
      )}
    </Async>
  );
}
function Refunds() {
  const [page, setPage] = useState(1);
  const q = useApi(`${P}/refunds`, { page, limit: 10 });
  const [open, setOpen] = useState('');
  const one = useApi(open ? `${P}/refunds/${open}` : null);
  return (
    <Card title="Refunds">
      <Async q={q}>{(d: any) => (<><Table rows={asList(d)} empty={<Empty title="No refunds" />} columns={[{ header: 'Date', cell: (r: any) => fmtDate(r.createdAt || r.requestedAt) }, { header: 'Amount', cell: (r: any) => money(r.amount, r.currency) }, { header: 'Status', cell: (r: any) => <Badge value={r.status} /> },
        { header: 'Actions', cell: (r: any) => <div className="row tight"><Button size="sm" variant="secondary" onClick={() => setOpen(r.id)}>Details</Button>{['PENDING', 'PROCESSING'].includes(r.status) ? <ActionButton run={() => api(`${P}/refunds/${r.id}/verify`, { method: 'POST' })} success="Checked with the provider." onDone={q.reload}>Verify</ActionButton> : null}</div> }]} /><Pagination meta={d.meta} page={page} onPage={setPage} /></>)}</Async>
      {open ? <Modal wide title="Refund" onClose={() => setOpen('')}><Async q={one}>{(r: any) => <RecordView record={r} />}</Async></Modal> : null}
    </Card>
  );
}
export default function Payments() {
  const [f, setF] = useState<any>({ page: 1 });
  const q = useApi(P, { ...f, limit: 15 });
  const [open, setOpen] = useState('');
  return (
    <div className="stack">
      <PageHeader title="Payments" />
      <Card>
        <div className="toolbar"><Filters values={f} onChange={setF} fields={[{ name: 'search', label: 'Search reference or user' }, { name: 'status', label: 'Status', options: ['PENDING', 'PROCESSING', 'SUCCESSFUL', 'FAILED', 'CANCELLED', 'REFUNDED', 'PARTIALLY_REFUNDED'].map((s) => [s, label(s)]) }, { name: 'provider', label: 'Provider', options: [['PAYSTACK', 'Paystack'], ['FLUTTERWAVE', 'Flutterwave']] }, { name: 'from', label: 'From', type: 'date' }, { name: 'to', label: 'To', type: 'date' }]} /></div>
        <Async q={q}>{(d: any) => (<>
          <Table rows={asList(d)} columns={[{ header: 'Reference', cell: (p: any) => <span className="mono">{p.reference}</span> }, { header: 'Date', cell: (p: any) => fmtDate(p.createdAt, true) }, { header: 'Amount', cell: (p: any) => money(p.amount, p.currency) }, { header: 'Status', cell: (p: any) => <Badge value={p.status} /> }, { header: 'Verification', cell: (p: any) => <Badge value={p.verificationStatus} /> }, { header: 'Open', cell: (p: any) => <Button size="sm" variant="secondary" onClick={() => setOpen(p.reference)}>Details</Button> }]} />
          <Pagination meta={d.meta} page={f.page} onPage={(page: number) => setF({ ...f, page })} />
        </>)}</Async>
      </Card>
      <Refunds />
      {open ? <Modal wide title={`Payment ${open}`} onClose={() => setOpen('')}><Detail reference={open} onChange={q.reload} /></Modal> : null}
    </div>
  );
}
