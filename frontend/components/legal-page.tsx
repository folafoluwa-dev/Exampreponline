import Link from 'next/link';
import type { LegalDoc } from '@/lib/legal';
import { PageBand } from './shell';

export function LegalPage({ title, doc }: { title: string; doc: LegalDoc }) {
  return (
    <>
      <PageBand eyebrow="Legal" title={title} text={doc.effectiveDate ? `Effective ${doc.effectiveDate}` : undefined} />
      <div className="wrap page-body prose">
        {doc.sections.length ? doc.sections.map((s) => <section key={s.heading}><h2>{s.heading}</h2>{s.paragraphs.map((p) => <p key={p}>{p}</p>)}</section>) : (
          <div className="card" data-dependency><h2>Not yet published</h2><p>The approved {title.toLowerCase()} has not been added to the site yet. Nothing on this page forms an agreement or a commitment.</p><p><Link href="/contact">Contact us</Link> if you have a question in the meantime.</p></div>
        )}
      </div>
    </>
  );
}
