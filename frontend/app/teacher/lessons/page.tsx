'use client';
import { useState } from 'react';
import { api } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { asList, money } from '@/lib/format';
import { useTaxonomy } from '@/lib/taxonomy';
import { ActionButton, Async, Badge, Button, Card, Empty, PageHeader, Pagination, Table } from '@/components/ui';
import { Filters } from '@/components/form';
export default function ManageLessons() {
  const [f, setF] = useState<any>({ page: 1 });
  const tax = useTaxonomy();
  const q = useApi('/teachers/me/lessons', { ...f, limit: 10 });
  const act = (path: string, method: 'POST' | 'DELETE' = 'POST') => () => api(path, { method });
  return (
    <>
      <PageHeader title="Lessons" actions={<Button href="/teacher/lessons/create">Create lesson</Button>} />
      <Card>
        <div className="toolbar"><Filters values={f} onChange={setF} fields={[{ name: 'search', label: 'Search' }, { name: 'subjectId', label: 'Subject', options: tax.subjectOptions }]} /></div>
        <Async q={q}>
          {(d: any) => (<>
            <Table rows={asList(d)} empty={<Empty title="No lessons yet" action={<Button size="sm" href="/teacher/lessons/create">Create your first lesson</Button>} />} columns={[
              { header: 'Title', cell: (l: any) => <strong>{l.title}</strong> },
              { header: 'Status', cell: (l: any) => <Badge value={l.status} /> },
              { header: 'Price', cell: (l: any) => money(l.price, l.currency) },
              { header: 'Duration', cell: (l: any) => (l.durationMinutes ? `${l.durationMinutes} min` : '—') },
              { header: 'Actions', cell: (l: any) => (
                <div className="row tight">
                  <Button size="sm" variant="secondary" href={`/teacher/lessons/${l.id}/edit`}>Edit</Button>
                  {l.status === 'PUBLISHED' ? <ActionButton confirm="Students will no longer be able to find or book it." run={act(`/teachers/me/lessons/${l.id}/unpublish`)} success="Lesson unpublished." onDone={q.reload}>Unpublish</ActionButton>
                    : l.status !== 'ARCHIVED' ? <ActionButton run={act(`/teachers/me/lessons/${l.id}/publish`)} success="Lesson published." onDone={q.reload}>Publish</ActionButton> : null}
                  {l.status !== 'ARCHIVED' ? <ActionButton variant="danger" confirm="Archive this lesson?" run={act(`/teachers/me/lessons/${l.id}`, 'DELETE')} success="Lesson archived." onDone={q.reload}>Archive</ActionButton> : null}
                </div>
              ) },
            ]} />
            <Pagination meta={d.meta} page={f.page} onPage={(page: number) => setF({ ...f, page })} />
          </>)}
        </Async>
      </Card>
    </>
  );
}
