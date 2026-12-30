'use client';
import { useParams } from 'next/navigation';
import { LessonDetailView } from '@/components/catalog';
/* The API looks lessons up by id, so the [slug] segment carries the lesson id. */
export default function LessonPage() {
  const { slug } = useParams<{ slug: string }>();
  return <div className="wrap page-body"><LessonDetailView id={slug} /></div>;
}
