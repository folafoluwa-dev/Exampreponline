import Link from 'next/link';
import { PageBand } from '@/components/shell';
import { Button } from '@/components/ui';
import { EXAMS } from '@/lib/exams';
export default function Examinations() {
  return (
    <>
      <PageBand eyebrow="Examinations" title="Choose your examination" text="Explore preparation areas, then register to practise." />
      <div className="wrap page-body stack">
        <div className="grid">{EXAMS.map((e) => <Link key={e.slug} href={`/examinations/${e.slug}`} className="card"><h2>{e.name}</h2><strong>{e.long}</strong><p className="muted">{e.text}</p><span>View preparation →</span></Link>)}</div>
        <div className="row"><Button href="/register">Register to practise</Button><Button variant="secondary" href="/student/practice">I already have an account</Button></div>
      </div>
    </>
  );
}
