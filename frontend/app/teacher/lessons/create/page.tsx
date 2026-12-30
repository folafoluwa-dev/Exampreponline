'use client';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';
import { Button, Card, PageHeader, useToast } from '@/components/ui';
import { Form } from '@/components/form';
import { useLessonFields } from '@/components/teacher';
export default function CreateLesson() {
  const router = useRouter();
  const toast = useToast();
  const fields = useLessonFields();
  return (
    <>
      <PageHeader title="Create lesson" crumbs={[['Lessons', '/teacher/lessons'], ['New']]} subtitle="Lessons are saved first; publish when ready." />
      <Card><Form fields={fields} submitLabel="Create lesson" onSubmit={(v: any) => api('/teachers/me/lessons', { method: 'POST', body: v })} onSuccess={() => { toast('Lesson created.'); router.push('/teacher/lessons'); }} secondary={<Button variant="ghost" href="/teacher/lessons">Cancel</Button>} /></Card>
    </>
  );
}
