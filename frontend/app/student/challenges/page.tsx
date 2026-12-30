'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useApi } from '@/lib/hooks';
import { asList, fmtDate, label } from '@/lib/format';
import { Async, Badge, Card, Empty, PageHeader, Pagination, Tabs } from '@/components/ui';
export default function Challenges() {
  const [status, setStatus] = useState('active');
  const [page, setPage] = useState(1);
  const q = useApi('/students/me/gamification/challenges', { status, page, limit: 12 });
  return (
    <>
      <PageHeader title="Challenges" subtitle="Scheduled tests with points and badges." />
      <Tabs value={status} onChange={(s: string) => { setStatus(s); setPage(1); }} tabs={[['active', 'Active'], ['upcoming', 'Upcoming'], ['completed', 'Completed'], ['all', 'All']]} />
      <Async q={q} isEmpty={(d: any) => !asList(d).length} empty={<Card><Empty title="No challenges here" text="Check back soon." /></Card>}>
        {(d: any) => (<><div className="grid">{asList(d).map((c) => (
          <Link key={c.id} href={`/student/challenges/${c.id}`} className="card">
            <div className="row between"><Badge value={c.status} /><span className="chip">{label(c.challengeType)}</span></div>
            <h3 style={{ marginTop: 10 }}>{c.title}</h3><p className="muted">{c.description}</p>
            <p className="muted">{fmtDate(c.startsAt)} – {fmtDate(c.endsAt)}<br />{c.questionCount} questions · {c.participantCount} joined · {c.rewardPoints} points</p>
          </Link>
        ))}</div><Pagination meta={d.meta} page={page} onPage={setPage} /></>)}
      </Async>
    </>
  );
}
