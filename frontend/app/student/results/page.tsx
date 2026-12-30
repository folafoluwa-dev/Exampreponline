import { PageHeader } from '@/components/ui';
import { AttemptList } from '@/components/attempt-list';
export default function Results() { return (<><PageHeader title="Results" subtitle="Completed attempts and their scores." /><AttemptList path="/exam-history" completedOnly /></>); }
