'use client';
import { useState } from 'react';
import { PageHeader, Tabs } from '@/components/ui';
import { ExamList, QuestionBrowser } from '@/components/study';
export default function PastQuestions() {
  const [tab, setTab] = useState('browse');
  return (
    <>
      <PageHeader title="Past questions" subtitle="Filter by examination, subject and year." />
      <Tabs value={tab} onChange={setTab} tabs={[['browse', 'Questions'], ['papers', 'Practise as a paper']]} />
      {tab === 'browse' ? <QuestionBrowser years /> : <ExamList mode="PAST_PAPER" empty="No past-paper sets yet" />}
    </>
  );
}
