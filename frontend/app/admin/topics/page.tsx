'use client';
import { useState } from 'react';
import { useTaxonomy } from '@/lib/taxonomy';
import { Alert, Badge, Button, PageHeader } from '@/components/ui';
import { Resource } from '@/components/resource';
import { Field } from '@/components/form';
const common: Field[] = [{ name: 'name', label: 'Name', required: true }, { name: 'slug', label: 'Slug' }, { name: 'description', label: 'Description', type: 'textarea' }, { name: 'sortOrder', label: 'Sort order', type: 'number' }, { name: 'isActive', label: 'Active', type: 'checkbox', default: true }];
const columns = [{ header: 'Name', cell: (r: any) => <strong>{r.name}</strong> }, { header: 'Slug', cell: (r: any) => r.slug }, { header: 'Status', cell: (r: any) => <Badge value={r.isActive === false ? 'Inactive' : 'Active'} tone={r.isActive === false ? 'warn' : 'ok'} /> }];
export default function Topics() {
  const tax = useTaxonomy(true);
  const [subjectId, setSubject] = useState('');
  const [topic, setTopic] = useState<any>(null);
  return (
    <div className="stack">
      <PageHeader title="Topics and subtopics" subtitle="Subject → topic → subtopic." />
      <div className="filters"><label><select aria-label="Subject" value={subjectId} onChange={(e) => { setSubject(e.target.value); setTopic(null); }}><option value="">Choose a subject…</option>{tax.subjectOptions.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label></div>
      {!subjectId ? <Alert>Choose a subject to see its topics.</Alert> : (
        <>
          <h2>Topics in {tax.subjectName(subjectId)}</h2>
          <Resource key={subjectId} list={`/topics/admin?subjectId=${encodeURIComponent(subjectId)}`} paged={false} noun="Topic" createPath="/topics" createFields={common} toBody={(v: any, row: any) => (row ? v : { ...v, subjectId })}
            updatePath={(r: any) => `/topics/${r.id}`} columns={columns} rowActions={(r: any) => <Button size="sm" variant="ghost" onClick={() => setTopic(r)}>Subtopics</Button>}
            remove={{ label: 'Delete', confirm: 'Delete this topic?', path: (r: any) => `/topics/${r.id}` }} />
          {topic ? (
            <>
              <h2>Subtopics of {topic.name}</h2>
              <Resource key={topic.id} list={`/subtopics/admin?topicId=${encodeURIComponent(topic.id)}`} paged={false} noun="Subtopic" createPath="/subtopics" createFields={common} toBody={(v: any, row: any) => (row ? v : { ...v, topicId: topic.id })}
                updatePath={(r: any) => `/subtopics/${r.id}`} columns={columns} remove={{ label: 'Delete', confirm: 'Delete this subtopic?', path: (r: any) => `/subtopics/${r.id}` }} />
            </>
          ) : null}
        </>
      )}
    </div>
  );
}
