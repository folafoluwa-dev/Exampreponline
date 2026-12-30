'use client';
import Link from 'next/link';
import { FiVideo, FiCalendar, FiInbox, FiDollarSign } from 'react-icons/fi';
import { useApi } from '@/lib/hooks';
import { useAuth } from '@/lib/auth';
import { asList } from '@/lib/format';
import { Async, Badge, Button, Card, Empty, PageHeader, StatCard } from '@/components/ui';
import { LessonName, when } from '@/components/bookings';
import { statusOf, useMe } from '@/components/teacher';
export default function TeacherDashboard() {
  const { user } = useAuth();
  const me = useMe();
  const upcoming = useApi('/teachers/me/bookings', { period: 'UPCOMING', page: 1, limit: 5 });
  const pending = useApi('/teachers/me/bookings', { status: 'PENDING', page: 1, limit: 5 });
  const lessons = useApi('/teachers/me/lessons', { page: 1, limit: 1 });
  const status = statusOf(me.data);
  const rows = (q: any, empty: string) => (
    <Async q={q} isEmpty={(d: any) => !asList(d).length} empty={<Empty title={empty} />}>
      {(d: any) => <ul className="list">{asList(d).map((b) => <li key={b.id}><div className="grow"><strong><LessonName own id={b.lessonId} /></strong><small>{when(b)}</small></div><Badge value={b.status} /><Link href={`/teacher/bookings?open=${b.id}`}>Open</Link></li>)}</ul>}
    </Async>
  );
  return (
    <div className="stack">
      <PageHeader title="Teacher dashboard" subtitle={`Welcome back, ${user?.firstName}.`} actions={<Button href="/teacher/lessons/create">Create lesson</Button>} />
      {me.error?.status === 404 ? <div className="banner"><div><h2>Set up your teacher profile</h2><p>Add your profile, then submit verification to be listed.</p></div><Button href="/teacher/profile">Start</Button></div>
        : me.data && status !== 'VERIFIED' && status !== 'APPROVED' ? <div className="banner"><div><h2>Verification {status ? <Badge value={status} /> : 'not submitted'}</h2><p>Your profile and lessons are public only after verification.</p></div><Button href="/teacher/verification">Review verification</Button></div> : null}
      <div className="stats">
        <StatCard label="Lessons" value={lessons.data?.meta?.total} icon={<FiVideo />} href="/teacher/lessons" />
        <StatCard label="Upcoming bookings" value={upcoming.data?.meta?.total} icon={<FiCalendar />} tone="green" href="/teacher/schedule" />
        <StatCard label="Awaiting your decision" value={pending.data?.meta?.total} icon={<FiInbox />} tone="orange" href="/teacher/bookings" />
        <StatCard label="Earnings" value="Not available" hint="No earnings service yet" icon={<FiDollarSign />} tone="violet" href="/teacher/earnings" />
      </div>
      <div className="grid-2">
        <Card title="Upcoming schedule" action={<Link href="/teacher/schedule">Calendar</Link>}>{rows(upcoming, 'Nothing scheduled')}</Card>
        <Card title="Requests to review" action={<Link href="/teacher/bookings">All bookings</Link>}>{rows(pending, 'No pending requests')}</Card>
      </div>
    </div>
  );
}
