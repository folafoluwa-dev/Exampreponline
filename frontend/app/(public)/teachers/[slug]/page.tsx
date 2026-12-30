'use client';
import { useParams } from 'next/navigation';
import { TeacherProfileView } from '@/components/catalog';
/* The API looks teachers up by id, so the [slug] segment carries the teacher id. */
export default function TeacherPage() {
  const { slug } = useParams<{ slug: string }>();
  return <div className="wrap page-body"><TeacherProfileView id={slug} /></div>;
}
