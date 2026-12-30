import { PageHeader } from '@/components/ui';
import { AttemptList } from '@/components/attempt-list';
export default function History() { return (<><PageHeader title="Examination history" subtitle="Every practice and examination attempt, including unfinished ones." /><AttemptList path="/exam-attempts" /></>); }
