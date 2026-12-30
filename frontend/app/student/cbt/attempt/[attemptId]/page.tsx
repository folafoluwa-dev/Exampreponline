'use client';
import { useParams } from 'next/navigation';
import { AttemptRunner } from '@/components/attempt-runner';
export default function Attempt() {
  const { attemptId } = useParams<{ attemptId: string }>();
  return <AttemptRunner key={attemptId} id={attemptId} />;
}
