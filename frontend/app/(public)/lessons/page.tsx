import { PageBand } from '@/components/shell';
import { LessonDirectory } from '@/components/catalog';
export default function Lessons() {
  return (<><PageBand eyebrow="Lessons" title="Browse lessons" text="Published lessons from verified teachers." /><div className="wrap page-body"><LessonDirectory /></div></>);
}
