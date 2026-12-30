'use client';
import { useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { PageHeader, Tabs } from '@/components/ui';
import { ExamList, QuestionBrowser } from '@/components/study';
export default function Practice() {
  const [tab, setTab] = useState(useSearchParams().get('subjectId') ? 'browse' : 'sets');
  return (
    <>
      <PageHeader title="Practice questions" subtitle="Scored practice sets, or browse the question bank by topic." />
      <Tabs value={tab} onChange={setTab} tabs={[['sets', 'Practice sets'], ['browse', 'Browse questions']]} />
      {tab === 'sets' ? <ExamList mode="PRACTICE" empty="No practice sets yet" /> : <QuestionBrowser />}
    </>
  );
}
