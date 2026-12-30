'use client';
import { useState } from 'react';
import { useApi } from '@/lib/hooks';
import { asList } from '@/lib/format';
import { Async, Button, Card, Empty, PageHeader, Tabs } from '@/components/ui';
export default function MyExaminations() {
  const types = useApi('/examination-types');
  const [type, setType] = useState('');
  const active = type || asList(types.data)[0]?.id;
  const subjects = useApi(active ? '/subjects' : null, { examinationTypeId: active });
  const ent = useApi('/subscriptions/entitlements');
  return (
    <>
      <PageHeader title="My examinations" subtitle={ent.data ? (ent.data.plan ? `Current plan: ${ent.data.plan.name}` : 'You are on free access.') : undefined} actions={<><Button variant="secondary" href="/student/mock-exams">Mock exams</Button><Button href="/student/practice">Practice</Button></>} />
      <Async q={types} isEmpty={(d: any) => !asList(d).length} empty={<Card><Empty title="No examinations published yet" /></Card>}>
        {(d: any) => (
          <>
            <Tabs value={active} onChange={setType} tabs={asList(d).map((t) => [t.id, t.name])} />
            <Async q={subjects} isEmpty={(s: any) => !asList(s).length} empty={<Card><Empty title="No subjects published for this examination" /></Card>}>
              {(s: any) => <div className="grid">{asList(s).map((x) => <Card key={x.id}><h3>{x.name}</h3><p className="muted">{x.description}</p><Button size="sm" variant="secondary" href={`/student/practice?subjectId=${x.id}`}>Practise questions</Button></Card>)}</div>}
            </Async>
          </>
        )}
      </Async>
    </>
  );
}
