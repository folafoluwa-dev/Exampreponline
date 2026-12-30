import Link from 'next/link';
import { PageBand } from '@/components/shell';
import { FAQS } from '@/lib/faq';
export default function Faq() {
  return (
    <>
      <PageBand eyebrow="Help" title="Frequently asked questions" />
      <div className="wrap page-body faq stack">
        {FAQS.map((s) => <section key={s.section}><h2>{s.section}</h2>{s.items.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}</section>)}
        <p>Still stuck? <Link href="/contact">Contact support</Link>.</p>
      </div>
    </>
  );
}
