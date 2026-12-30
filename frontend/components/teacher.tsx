'use client';
import { useApi } from '@/lib/hooks';
import { pick } from '@/lib/format';
import { Field } from './form';
import { useTaxonomy } from '@/lib/taxonomy';

export const useMe = () => useApi('/teachers/me');
export const statusOf = (t: any) => pick(t, 'verificationStatus', 'verification.status', 'status') || (t?.verifiedAt ? 'VERIFIED' : undefined);
/** Related ids in whichever shape the private profile returns them. */
export const relatedIds = (t: any, key: 'subject' | 'examinationType'): string[] =>
  t?.[`${key}Ids`] || (t?.[`${key}s`] || []).map((x: any) => x[`${key}Id`] || x[key]?.id || x.id).filter(Boolean);

export function useLessonFields(): Field[] {
  const tax = useTaxonomy();
  return [
    { name: 'title', label: 'Title', required: true, full: true },
    { name: 'description', label: 'Description', type: 'textarea', required: true },
    { name: 'learningObjectives', label: 'Learning objectives (one per line)', type: 'list', required: true },
    { name: 'subjectId', label: 'Subject', type: 'select', required: true, options: tax.subjectOptions },
    { name: 'format', label: 'Format', required: true, default: 'ONE_TO_ONE', suggest: ['ONE_TO_ONE'], hint: 'ONE_TO_ONE is the documented value; the server validates others.' },
    { name: 'deliveryMode', label: 'Delivery mode', required: true, default: 'ONLINE', suggest: ['ONLINE'], hint: 'ONLINE is the documented value; the server validates others.' },
    { name: 'durationMinutes', label: 'Duration (minutes)', type: 'number', required: true, min: 1 },
    { name: 'price', label: 'Price', type: 'number', required: true, min: 0 },
    { name: 'currency', label: 'Currency', required: true, default: 'NGN', maxLength: 3 },
    { name: 'examinationTypeIds', label: 'Examinations', type: 'multi', options: tax.typeOptions },
    { name: 'maxStudents', label: 'Maximum students', type: 'number', min: 1, nullable: true },
    { name: 'minimumNoticeMinutes', label: 'Minimum notice (minutes)', type: 'number', min: 0 },
    { name: 'cancellationDeadlineHours', label: 'Cancellation deadline (hours)', type: 'number', min: 0 },
    { name: 'reschedulingDeadlineHours', label: 'Rescheduling deadline (hours)', type: 'number', min: 0 },
    { name: 'requiresTeacherApproval', label: 'I approve each booking', type: 'checkbox' },
    { name: 'allowRescheduling', label: 'Students may reschedule', type: 'checkbox', default: true },
  ];
}
