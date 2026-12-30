import { PageHeader, Button } from '@/components/ui';
import { TeacherDirectory } from '@/components/catalog';
export default function FindTeachers() {
  return (<><PageHeader title="Find teachers" subtitle="Verified teachers. Open a profile to see their lessons and book." actions={<Button variant="secondary" href="/lessons">Browse all lessons</Button>} /><TeacherDirectory /></>);
}
