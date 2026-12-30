'use client';
import { useParams } from 'next/navigation';
import { api } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { Alert, Async, Badge, Button, Card, PageHeader } from '@/components/ui';
import { Form } from '@/components/form';
import { relatedIds, useLessonFields } from '@/components/teacher';
export default function EditLesson() {
  const { id } = useParams<{ id: string }>();
  const q = useApi(`/teachers/me/lessons/${id}`);
  const fields = useLessonFields();
  return (
    <>
      <PageHeader title="Edit lesson" crumbs={[['Lessons', '/teacher/lessons'], ['Edit']]} actions={q.data?.status ? <Badge value={q.data.status} /> : null} />
      <Async q={q}>
        {(l: any) => l.status === 'ARCHIVED' ? <Card><Alert tone="warn">Archived lessons cannot be edited.</Alert><Button href="/teacher/lessons">Back to lessons</Button></Card> : (
          <Card><Form fields={fields} initial={{ ...l, price: l.price != null ? Number(l.price) : '', subjectId: l.subjectId || l.subject?.id, examinationTypeIds: relatedIds(l, 'examinationType') }} success="Lesson saved." onSubmit={(v: any) => api(`/teachers/me/lessons/${id}`, { method: 'PATCH', body: v })} onSuccess={q.reload} secondary={<Button variant="ghost" href="/teacher/lessons">Back</Button>} /></Card>
        )}
      </Async>
    </>
  );
}
