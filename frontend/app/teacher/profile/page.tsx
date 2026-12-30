'use client';
import { api } from '@/lib/api';
import { useTaxonomy } from '@/lib/taxonomy';
import { useAuth } from '@/lib/auth';
import { Alert, Async, Badge, Button, Card, PageHeader } from '@/components/ui';
import { Form, Field } from '@/components/form';
import { relatedIds, statusOf, useMe } from '@/components/teacher';
export default function TeacherProfile() {
  const me = useMe();
  const tax = useTaxonomy();
  const { user } = useAuth();
  const missing = me.error?.status === 404;
  const fields: Field[] = [
    { name: 'firstName', label: 'First name', required: true, default: user?.firstName }, { name: 'lastName', label: 'Last name', required: true, default: user?.lastName },
    { name: 'headline', label: 'Headline', nullable: true, full: true, placeholder: 'e.g. Mathematics teacher' },
    { name: 'bio', label: 'Biography', type: 'textarea', nullable: true },
    { name: 'yearsOfExperience', label: 'Years of experience', type: 'number', min: 0 },
    { name: 'hourlyRate', label: 'Hourly rate', type: 'number', min: 0, nullable: true },
    { name: 'qualifications', label: 'Qualifications (one per line)', type: 'list' },
    { name: 'qualificationSummary', label: 'Qualification summary', type: 'textarea', nullable: true },
    { name: 'teachingLanguages', label: 'Teaching languages (one per line)', type: 'list' },
    { name: 'subjectIds', label: 'Subjects', type: 'multi', options: tax.subjectOptions },
    { name: 'examinationTypeIds', label: 'Examinations', type: 'multi', options: tax.typeOptions },
    { name: 'publicEmail', label: 'Public email (shown on your profile)', type: 'email', nullable: true },
    { name: 'publicPhone', label: 'Public phone (shown on your profile)', type: 'tel', nullable: true },
  ];
  const form = (t?: any) => (
    <Form key={t ? 'edit' : 'new'} fields={fields} initial={t ? { ...t, subjectIds: relatedIds(t, 'subject'), examinationTypeIds: relatedIds(t, 'examinationType') } : undefined}
      submitLabel={t ? 'Save profile' : 'Create profile'} success="Profile saved." onSubmit={(v: any) => api('/teachers/me', { method: t ? 'PATCH' : 'POST', body: v })} onSuccess={me.reload} />
  );
  return (
    <>
      <PageHeader title="Professional profile" actions={me.data ? <>{statusOf(me.data) ? <Badge value={statusOf(me.data)} /> : null}<Button variant="secondary" href="/teacher/verification">Verification</Button></> : null} />
      {missing ? <><Alert>You do not have a teacher profile yet. Create it below.</Alert><Card>{form()}</Card></> : (
        <Async q={me}>
          {(t: any) => (
            <div className="grid-main">
              <Card title="Public details">{form(t)}</Card>
              <Card title="Profile photo"><p className="muted">Shown publicly after verification.</p><Form fields={[{ name: 'file', label: 'Image (JPG or PNG)', type: 'file', accept: 'image/png,image/jpeg', required: true, full: true }]} submitLabel="Upload photo" resetOnSuccess success="Photo uploaded." onSubmit={(v: any) => { const form = new FormData(); form.append('file', v.file); return api('/teachers/me/profile-photo', { method: 'POST', form }); }} onSuccess={me.reload} /></Card>
            </div>
          )}
        </Async>
      )}
    </>
  );
}
