'use client';
import { useState } from 'react';
import { api } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { asList } from '@/lib/format';
import { useTaxonomy } from '@/lib/taxonomy';
import { ActionButton, Async, Button, Card, Empty, PageHeader, Pagination } from '@/components/ui';
import { Filters } from '@/components/form';
export default function Bookmarks() {
  const tax = useTaxonomy();
  const [f, setF] = useState<any>({ page: 1 });
  const q = useApi('/students/me/bookmarks', { ...f, limit: 10 });
  return (
    <>
      <PageHeader title="Bookmarked questions" />
      <div className="stack">
        <Filters values={f} onChange={setF} fields={[{ name: 'examinationTypeId', label: 'Examination', options: tax.typeOptions }, { name: 'subjectId', label: 'Subject', options: tax.subjectOptions }]} />
        <Async q={q} isEmpty={(d: any) => !asList(d).length} empty={<Card><Empty title="No bookmarks yet" text="Bookmark questions while you browse to revisit them here." action={<Button size="sm" href="/student/practice">Browse questions</Button>} /></Card>}>
          {(d: any) => (<>
            {asList(d).map((b) => {
              const x = b.question || b;
              const qid = b.questionId || x.id;
              return (
                <Card key={b.id || qid}>
                  <p className="stem">{x.stem || 'Question text not included.'}</p>
                  {x.options?.length ? <details><summary>Show options</summary><ol type="A">{x.options.map((o: any, i: number) => <li key={o.id || i}>{o.content || o.text}</li>)}</ol></details> : null}
                  <div className="row"><Button size="sm" variant="secondary" href={`/student/practice${x.subjectId ? `?subjectId=${x.subjectId}` : ''}`}>Practise this subject</Button>
                    <ActionButton variant="danger" confirm="Remove this bookmark?" run={() => api(`/students/me/bookmarks/${qid}`, { method: 'DELETE' })} success="Bookmark removed." onDone={q.reload}>Remove</ActionButton></div>
                </Card>
              );
            })}
            <Pagination meta={d.meta} page={f.page} onPage={(page: number) => setF({ ...f, page })} />
          </>)}
        </Async>
      </div>
    </>
  );
}
