'use client';
import Link from 'next/link';
import { useApi } from '@/lib/hooks';
import { fmtDate } from '@/lib/format';

/** Booking records carry only a lessonId; this looks the title up once per row. */
export function LessonName({ id, own }: { id: string; own?: boolean }) {
  const q = useApi(id ? `${own ? '/teachers/me/lessons' : '/lessons'}/${id}` : null);
  return <span>{q.data?.title || (q.loading ? 'Loading…' : 'Lesson')}</span>;
}
export const when = (b: any) => fmtDate(b.scheduledStartAt, true);
export const OPEN = ['PENDING', 'PENDING_PAYMENT', 'CONFIRMED', 'RESCHEDULED'];
