'use client';
import { useState } from 'react';
import { api } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { asList, fmtDate, label, pick } from '@/lib/format';
import { ActionButton, Async, Badge, Button, Card, Empty, Modal, PageHeader, Pagination, Table, useToast } from '@/components/ui';
import { Filters, Form } from '@/components/form';
function Article({ id, fallback }: any) {
  const q = useApi(id ? `/admin/blog/${id}` : null);
  return <span>{fallback || q.data?.title || id || '—'}</span>;
}
export default function Comments() {
  const [f, setF] = useState<any>({ page: 1 });
  const q = useApi('/admin/blog/comments', { ...f, limit: 15 });
  const reports = useApi('/admin/blog/comments/reports');
  const [report, setReport] = useState<any>(null);
  const toast = useToast();
  const moderate = (c: any, status: string) => (note?: string) => api(`/admin/blog/comments/${c.id}/moderate`, { method: 'PATCH', body: { status, note } });
  return (
    <div className="stack">
      <PageHeader title="Comment moderation" crumbs={[['Blog', '/admin/blog'], ['Comments']]} />
      <Card title="Comments">
        <div className="toolbar"><Filters values={f} onChange={setF} fields={[{ name: 'status', label: 'Status', options: ['PENDING', 'APPROVED', 'REJECTED', 'SPAM'].map((s) => [s, label(s)]) }, { name: 'hasOpenReports', label: 'Reports', options: [['true', 'Has open reports']] }]} /></div>
        <Async q={q}>
          {(d: any) => (<>
            <Table rows={asList(d)} empty={<Empty title="No comments" />} columns={[
              { header: 'Comment', cell: (c: any) => c.content }, { header: 'Article', cell: (c: any) => <Article id={c.postId} fallback={c.post?.title} /> }, { header: 'Date', cell: (c: any) => fmtDate(c.createdAt) }, { header: 'Status', cell: (c: any) => <Badge value={c.status} /> },
              { header: 'Actions', cell: (c: any) => <div className="row tight">{c.status !== 'APPROVED' ? <ActionButton run={moderate(c, 'APPROVED')} success="Approved." onDone={q.reload}>Approve</ActionButton> : null}{c.status !== 'REJECTED' ? <ActionButton reason="Note" run={moderate(c, 'REJECTED')} success="Hidden." onDone={q.reload}>Hide</ActionButton> : null}{c.status !== 'SPAM' ? <ActionButton variant="danger" confirm="Mark as spam?" run={moderate(c, 'SPAM')} success="Marked as spam." onDone={q.reload}>Spam</ActionButton> : null}</div> },
            ]} />
            <Pagination meta={d.meta} page={f.page} onPage={(page: number) => setF({ ...f, page })} />
          </>)}
        </Async>
      </Card>
      <Card title="Open reports">
        <Async q={reports} isEmpty={(d: any) => !asList(d).length} empty={<Empty title="No open reports" />}>
          {(d: any) => <ul className="list">{asList(d).map((r) => (
            <li key={r.id}><div className="grow"><strong>{r.reason}</strong><small>{pick(r, 'comment.content')}</small></div>
              <Button size="sm" variant="secondary" onClick={() => setReport(r)}>Review</Button></li>
          ))}</ul>}
        </Async>
      </Card>
      {report ? (
        <Modal title="Review report" onClose={() => setReport(null)}>
          <Form fields={[{ name: 'status', label: 'New report status', required: true, full: true, hint: 'Enter a BlogCommentReportStatus value from Swagger. The API reference does not list them.' }, { name: 'note', label: 'Note', type: 'textarea' }]}
            submitLabel="Save review" onSubmit={(v: any) => api(`/admin/blog/comments/reports/${report.id}/review`, { method: 'PATCH', body: v })} onSuccess={() => { toast('Report reviewed.'); setReport(null); reports.reload(); }} />
        </Modal>
      ) : null}
    </div>
  );
}
