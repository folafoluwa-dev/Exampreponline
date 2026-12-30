'use client';
import Link from 'next/link';
import { FiUsers, FiHelpCircle, FiCheckCircle, FiCreditCard, FiRepeat, FiFileText } from 'react-icons/fi';
import { useApi } from '@/lib/hooks';
import { asList, fmtDate, money } from '@/lib/format';
import { Async, Badge, Card, Empty, PageHeader, StatCard, Unavailable } from '@/components/ui';
/** Each figure loads on its own, so a missing permission hides only that figure. */
const figure = (q: any, pickValue: (d: any) => any) => (q.error ? (q.error.status === 403 ? 'No access' : 'Error') : q.data ? pickValue(q.data) ?? '—' : '…');
export default function AdminDashboard() {
  const users = useApi('/users', { page: 1, limit: 1 });
  const questions = useApi('/questions/admin', { page: 1, limit: 1 });
  const teachers = useApi('/admin/teachers', { page: 1, limit: 1 });
  const payStats = useApi('/admin/payments/stats');
  const subs = useApi('/admin/subscriptions/stats');
  const blog = useApi('/admin/blog/analytics', { limit: 5 });
  const recent = useApi('/admin/payments', { page: 1, limit: 6 });
  return (
    <div className="stack">
      <PageHeader title="Admin dashboard" subtitle="Live figures from the platform." />
      <div className="stats">
        <StatCard label="Users" value={figure(users, (d) => d.meta?.total)} icon={<FiUsers />} href="/admin/users" />
        <StatCard label="Questions" value={figure(questions, (d) => d.meta?.total)} icon={<FiHelpCircle />} tone="violet" href="/admin/questions" />
        <StatCard label="Teacher profiles" value={figure(teachers, (d) => d.meta?.total)} icon={<FiCheckCircle />} tone="green" href="/admin/teachers" />
        <StatCard label="Payments" value={figure(payStats, (d) => d.payments?.total)} hint={payStats.data ? `${payStats.data.payments?.failedCount || 0} failed` : undefined} icon={<FiCreditCard />} tone="orange" href="/admin/payments" />
        <StatCard label="Active subscriptions" value={figure(subs, (d) => d.activeSubscriptions)} icon={<FiRepeat />} href="/admin/subscriptions" />
        <StatCard label="Articles" value={figure(blog, (d) => d.totalPosts)} hint={blog.data ? `${blog.data.totalViews} views` : undefined} icon={<FiFileText />} tone="violet" href="/admin/blog" />
      </div>
      <div className="grid-main">
        <Card title="Recent payments" action={<Link href="/admin/payments">All payments</Link>}>
          <Async q={recent} isEmpty={(d: any) => !asList(d).length} empty={<Empty title="No payments yet" />}>
            {(d: any) => <ul className="list">{asList(d).map((p) => <li key={p.id}><div className="grow"><strong className="mono">{p.reference}</strong><small>{fmtDate(p.createdAt, true)}</small></div><span>{money(p.amount, p.currency)}</span><Badge value={p.status} /></li>)}</ul>}
          </Async>
        </Card>
        <Card title="Successful payment volume">
          <Async q={payStats} isEmpty={(d: any) => !d.payments?.successfulVolume?.length} empty={<Empty title="No successful payments yet" />}>
            {(d: any) => <ul className="list">{d.payments.successfulVolume.map((v: any) => <li key={v.purpose + v.currency}><span>{v.purpose.replace('_', ' ').toLowerCase()} ({v.count})</span><strong>{money(v.amount, v.currency)}</strong></li>)}</ul>}
          </Async>
        </Card>
      </div>
      <Unavailable title="Platform alerts and activity feed are not available" reason="There is no activity or alert service yet." needs={['GET /admin/activity', 'GET /admin/alerts']} />
    </div>
  );
}
