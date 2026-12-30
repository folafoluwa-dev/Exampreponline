import { PageHeader } from '@/components/ui';
import { ExamList } from '@/components/study';
export default function MockExams() {
  return (<><PageHeader title="Mock examinations" subtitle="Read the instructions before you start; timed exams begin immediately." /><ExamList mode="CBT" empty="No mock exams yet" /></>);
}
