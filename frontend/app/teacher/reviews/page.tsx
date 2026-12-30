'use client';
import { useState } from 'react';
import { useApi } from '@/lib/hooks';
import { asList } from '@/lib/format';
import { Async, Card, Empty, PageHeader, Pagination } from '@/components/ui';
import { Reviews } from '@/components/catalog';
export default function TeacherReviews() {
  const [page, setPage] = useState(1);
  const q = useApi('/teachers/me/lessons', { page, limit: 6 });
  return (
    <div className="stack">
      <PageHeader title="Reviews" subtitle="Published reviews for each of your lessons. Reviews are read-only; moderation is handled by administrators." />
      <Async q={q} isEmpty={(d: any) => !asList(d).length} empty={<Card><Empty title="No lessons yet" /></Card>}>
        {(d: any) => (<>{asList(d).map((l) => <Card key={l.id} title={l.title}><Reviews lessonId={l.id} /></Card>)}<Pagination meta={d.meta} page={page} onPage={setPage} /></>)}
      </Async>
    </div>
  );
}
