'use client';
import { useState } from 'react';
import { useApi } from '@/lib/hooks';
import { asList, money } from '@/lib/format';
import { Async, Badge, Button, Card, Empty, PageHeader, Pagination, Table, Tabs } from '@/components/ui';
import { LessonName, when } from '@/components/bookings';
export default function MyLessons() {
  const [period, setPeriod] = useState('UPCOMING');
  const [page, setPage] = useState(1);
  const q = useApi('/bookings', { period, page, limit: 10 });
  return (
    <>
      <PageHeader title="My lessons" actions={<Button href="/student/teachers">Find a teacher</Button>} />
      <Tabs value={period} onChange={(p: string) => { setPeriod(p); setPage(1); }} tabs={[['UPCOMING', 'Upcoming'], ['PREVIOUS', 'Previous']]} />
      <Card>
        <Async q={q}>
          {(d: any) => (<>
            <Table rows={asList(d)} empty={<Empty title="No bookings" text="Lessons you book will appear here." action={<Button size="sm" href="/lessons">Browse lessons</Button>} />} columns={[
              { header: 'Lesson', cell: (b: any) => <LessonName id={b.lessonId} /> },
              { header: 'Schedule', cell: when },
              { header: 'Booking', cell: (b: any) => <Badge value={b.status} /> },
              { header: 'Payment', cell: (b: any) => <Badge value={b.paymentStatus} /> },
              { header: 'Price', cell: (b: any) => money(b.priceSnapshot, b.currency) },
              { header: 'Open', cell: (b: any) => <Button size="sm" variant="secondary" href={`/student/lessons/${b.id}`}>Details</Button> },
            ]} />
            <Pagination meta={d.meta} page={page} onPage={setPage} />
          </>)}
        </Async>
      </Card>
    </>
  );
}
