'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useApi } from '@/lib/hooks';
import { asList, fmtDate, label, num, pick } from '@/lib/format';
import { Async, Badge, Button, Card, Empty, Pagination, Table } from './ui';
import { Filters } from './form';

export function AttemptList({ path, completedOnly }: { path: string; completedOnly?: boolean }) {
  const q = useApi(path);
  const [f, setF] = useState<any>({ page: 1, sort: 'new' });
  return (
    <Card>
      <div className="toolbar"><Filters values={f} onChange={setF} fields={[{ name: 'mode', label: 'Mode', options: [['CBT', 'Mock exam'], ['PRACTICE', 'Practice'], ['PAST_PAPER', 'Past paper']] }, ...(completedOnly ? [] : [{ name: 'status', label: 'Status', options: ['IN_PROGRESS', 'SUBMITTED', 'GRADED', 'EXPIRED', 'ABANDONED'].map((s) => [s, label(s)]) }]), { name: 'sort', label: 'Order', options: [['new', 'Newest first'], ['old', 'Oldest first']] }]} /></div>
      <Async q={q}>
        {(d: any) => {
          const when = (a: any) => new Date(pick(a, 'submittedAt', 'result.submittedAt', 'startedAt', 'createdAt') || 0).getTime();
          const rows = asList(d).filter((a) => (!completedOnly || !['IN_PROGRESS', 'ABANDONED'].includes(a.status)) && (!f.mode || a.mode === f.mode) && (!f.status || a.status === f.status))
            .sort((a, b) => (f.sort === 'old' ? when(a) - when(b) : when(b) - when(a)));
          const pages = Math.ceil(rows.length / 10);
          const page = Math.min(f.page, pages || 1);
          return (
            <>
              <Table rows={rows.slice((page - 1) * 10, page * 10)} empty={<Empty title={completedOnly ? 'No results yet' : 'No activity yet'} text="Your tests will be listed here." action={<Button size="sm" href="/student/mock-exams">Find a test</Button>} />} columns={[
                { header: 'Examination', cell: (a: any) => pick(a, 'title', 'cbtExam.title') || 'Examination' },
                { header: 'Date', cell: (a: any) => fmtDate(pick(a, 'submittedAt', 'result.submittedAt', 'startedAt', 'createdAt'), true) },
                { header: 'Mode', cell: (a: any) => label(a.mode) },
                { header: 'Status', cell: (a: any) => (a.status ? <Badge value={a.status} /> : '—') },
                { header: 'Score', cell: (a: any) => num(pick(a, 'result.percentage', 'percentage'), '%') },
                { header: 'Open', cell: (a: any) => { const id = pick(a, 'attemptId', 'id'); return a.status === 'IN_PROGRESS' ? <Link href={`/student/cbt/attempt/${id}`}>Resume</Link> : <Link href={`/student/results/${id}`}>View result</Link>; } },
              ]} />
              <Pagination meta={{ totalPages: pages }} page={page} onPage={(p: number) => setF({ ...f, page: p })} />
            </>
          );
        }}
      </Async>
    </Card>
  );
}
