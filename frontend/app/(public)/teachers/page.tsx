import { PageBand } from '@/components/shell';
import { TeacherDirectory } from '@/components/catalog';
export default function Teachers() {
  return (<><PageBand eyebrow="Teachers" title="Find a teacher" text="Only teachers who have passed verification are listed." /><div className="wrap page-body"><TeacherDirectory /></div></>);
}
