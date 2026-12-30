'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useApi } from '@/lib/hooks';
import { asList, fmtDate, fullName } from '@/lib/format';
import { Async, Card, Empty, PageHeader, Pagination, Table, Unavailable } from '@/components/ui';
import { LessonName } from '@/components/bookings';
export default function Students() {
  const [page, setPage] = useState(1);
  const q = useApi('/teachers/me/bookings', { page, limit: 50 });
  return (
    <div className="stack">
      <PageHeader title="Students" subtitle="Students who have booked your lessons." />
      <Unavailable title="Student profiles are not available yet" reason="Booking records identify students by reference only, so names and contact details cannot be shown here." needs={['GET /teachers/me/students → authorised name and booking summary per student']} />
      <Card>
        <Async q={q}>
          {(d: any) => {
            const by: Record<string, any> = {};
            asList(d).forEach((b) => { const s = (by[b.studentId] ||= { id: b.studentId, student: b.student, count: 0, last: b }); s.count++; if (b.scheduledStartAt > s.last.scheduledStartAt) s.last = b; });
            return (<>
              <Table rows={Object.values(by)} empty={<Empty title="No students yet" text="They appear once a lesson is booked." />} columns={[
                { header: 'Student', cell: (s: any) => (s.student ? fullName(s.student) : <span className="mono">Ref {String(s.id).slice(0, 8)}</span>) },
                { header: 'Bookings on this page', cell: (s: any) => s.count },
                { header: 'Latest lesson', cell: (s: any) => <LessonName own id={s.last.lessonId} /> },
                { header: 'Latest date', cell: (s: any) => fmtDate(s.last.scheduledStartAt) },
                { header: 'Booking', cell: (s: any) => <Link href={`/teacher/bookings?open=${s.last.id}`}>Open</Link> },
              ]} />
              <Pagination meta={d.meta} page={page} onPage={setPage} />
            </>);
          }}
        </Async>
      </Card>
    </div>
  );
}
