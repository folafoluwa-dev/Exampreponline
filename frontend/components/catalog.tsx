'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FiStar, FiClock, FiMonitor, FiUsers, FiCheckCircle, FiCheck } from 'react-icons/fi';
import { api } from '@/lib/api';
import { useApi } from '@/lib/hooks';
import { useAuth } from '@/lib/auth';
import { asList, fmtDate, fullName, initials, label, money, num, pick, safeUrl } from '@/lib/format';
import { useTaxonomy } from '@/lib/taxonomy';
import { Alert, Async, Badge, Button, Card, Empty, Pagination, RecordView, Unavailable } from './ui';
import { Filters, Form } from './form';

export function Avatar({ name, src, lg }: any) {
  const url = safeUrl(src);
  return url ? <img className={`avatar${lg ? ' lg' : ''}`} src={url} alt="" /> : <span className={`avatar${lg ? ' lg' : ''}`} aria-hidden>{initials(name)}</span>;
}
export const teacherOf = (lesson: any) => {
  const t = pick(lesson, 'teacher', 'teacherProfile');
  return t ? { id: t.id, name: fullName(t.user ? { ...t.user, ...t } : t) } : { id: lesson?.teacherId, name: '' };
};
export const weekday = (d: any) => label(d);
export const minutes = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

export function TeacherCard({ t, href }: any) {
  return (
    <Link href={href || `/teachers/${t.id}`} className="card">
      <div className="person"><Avatar name={t.fullName} src={t.profilePhotoUrl} lg /><div><h3>{t.fullName}</h3><span className="muted">{t.headline || 'Teacher'}</span></div></div>
      <div className="tags">{t.verifiedAt ? <Badge value="VERIFIED" /> : null}{(t.subjects || []).slice(0, 3).map((s: any) => <span key={s.id} className="chip">{s.name}</span>)}</div>
      <p className="muted">{num(t.yearsOfExperience)} years’ experience{t.hourlyRate != null ? ` · ${money(t.hourlyRate, t.currency)}/hour` : ''}</p>
    </Link>
  );
}

export function TeacherDirectory({ base = '/teachers' }) {
  const [f, setF] = useState<any>({ page: 1 });
  const tax = useTaxonomy();
  const q = useApi('/teachers', { ...f, limit: 12 });
  return (
    <div className="stack">
      <Filters values={f} onChange={setF} fields={[{ name: 'subjectId', label: 'Subject', options: tax.subjectOptions }, { name: 'examinationTypeId', label: 'Examination', options: tax.typeOptions }, { name: 'language', label: 'Teaching language' }, { name: 'qualification', label: 'Qualification' }]} />
      <Async q={q} isEmpty={(d: any) => !asList(d).length} empty={<Empty title="No teachers to show" text="No verified teachers match these filters yet." />}>
        {(d: any) => (<><div className="grid">{asList(d).map((t) => <TeacherCard key={t.id} t={t} href={base === '/teachers' ? undefined : `${base}/${t.id}`} />)}</div><Pagination meta={d.meta} page={f.page} onPage={(page: number) => setF({ ...f, page })} /></>)}
      </Async>
    </div>
  );
}

export function LessonCard({ l }: any) {
  const t = teacherOf(l);
  return (
    <Link href={`/lessons/${l.id}`} className="card">
      <div className="tags">{pick(l, 'subject.name') ? <span className="chip">{l.subject.name}</span> : null}{l.format ? <span className="chip">{label(l.format)}</span> : null}</div>
      <h3>{l.title || 'Untitled lesson'}</h3>
      {t.name ? <p className="muted">with {t.name}</p> : null}
      <div className="row between"><strong>{l.price != null ? money(l.price, l.currency) : 'Price on request'}</strong>{l.durationMinutes ? <span className="muted"><FiClock /> {l.durationMinutes} min</span> : null}</div>
    </Link>
  );
}

export function LessonDirectory({ teacherId }: { teacherId?: string }) {
  const [f, setF] = useState<any>({ page: 1 });
  const tax = useTaxonomy();
  const q = useApi('/lessons', { ...f, teacherId, limit: 12 });
  return (
    <div className="stack">
      {teacherId ? null : <Filters values={f} onChange={setF} fields={[{ name: 'search', label: 'Search lessons' }, { name: 'subjectId', label: 'Subject', options: tax.subjectOptions }, { name: 'examinationTypeId', label: 'Examination', options: tax.typeOptions }, { name: 'maxPrice', label: 'Maximum price', type: 'number' }]} />}
      <Async q={q} isEmpty={(d: any) => !asList(d).length} empty={<Empty title="No lessons published" text={teacherId ? 'This teacher has no published lessons yet.' : 'No published lessons match your search.'} />}>
        {(d: any) => (<><div className="grid">{asList(d).map((l) => <LessonCard key={l.id} l={l} />)}</div><Pagination meta={d.meta} page={f.page} onPage={(page: number) => setF({ ...f, page })} /></>)}
      </Async>
    </div>
  );
}

export function Reviews({ lessonId }: { lessonId: string }) {
  const [page, setPage] = useState(1);
  const q = useApi(`/lessons/${lessonId}/reviews`, { page, limit: 8 });
  return (
    <Async q={q} isEmpty={(d: any) => !asList(d).length} empty={<p className="muted">No published reviews yet.</p>}>
      {(d: any) => (<><ul className="list">{asList(d).map((r) => (
        <li key={r.id}><div className="grow"><strong aria-label={`${r.rating} stars`}><FiStar /> {r.rating} / 5</strong><span>{r.comment || 'No written comment.'}</span>{r.teacherReply ? <small> — Teacher reply: {r.teacherReply}</small> : null}</div><small className="muted">{fmtDate(r.createdAt)}</small></li>
      ))}</ul><Pagination meta={d.meta} page={page} onPage={setPage} /></>)}
    </Async>
  );
}

export function BookingBox({ lesson }: any) {
  const { user } = useAuth();
  const router = useRouter();
  if (lesson.status && lesson.status !== 'PUBLISHED') return <Alert tone="warn">This lesson is not currently open for booking.</Alert>;
  if (!user) return (<><p className="muted">Sign in as a student to request a time.</p><Button href={`/login?next=/lessons/${lesson.id}`}>Sign in to book</Button></>);
  if (user.role !== 'STUDENT') return <Alert>Booking is available to student accounts.</Alert>;
  return (
    <Form
      fields={[{ name: 'scheduledStartAt', label: 'Preferred start (your local time)', type: 'datetime', required: true, full: true, hint: lesson.minimumNoticeMinutes ? `At least ${Math.ceil(lesson.minimumNoticeMinutes / 60)} hour(s) notice required.` : 'The server checks the teacher’s availability.' }, { name: 'studentNotes', label: 'Notes for the teacher', type: 'textarea' }]}
      submitLabel="Request booking"
      onSubmit={(v: any) => api('/bookings', { method: 'POST', body: { lessonId: lesson.id, ...v } })}
      onSuccess={(b: any) => router.push(`/student/lessons/${b.id}`)}
    />
  );
}

export function TeacherProfileView({ id }: { id: string }) {
  const q = useApi(`/teachers/${id}`);
  return (
    <Async q={q}>
      {(t: any) => (
        <div className="stack">
          <Card>
            <div className="person"><Avatar name={t.fullName} src={t.profilePhotoUrl} lg /><div><h1>{t.fullName}</h1><span className="muted">{t.headline}</span></div></div>
            <div className="tags">{t.verifiedAt ? <span className="badge badge-ok"><FiCheckCircle /> Verified {fmtDate(t.verifiedAt)}</span> : null}{(t.teachingLanguages || []).map((l: string) => <span key={l} className="chip">{l}</span>)}</div>
          </Card>
          <div className="grid-main">
            <div className="stack">
              <Card title="About"><p>{t.bio || 'No biography provided.'}</p></Card>
              <Card title="Qualifications"><p>{t.qualificationSummary}</p>{t.qualifications?.length ? <ul>{t.qualifications.map((x: string) => <li key={x}>{x}</li>)}</ul> : <p className="muted">None listed.</p>}<p className="muted">{num(t.yearsOfExperience)} years’ teaching experience</p></Card>
              <Card title="Lessons"><LessonDirectory teacherId={t.id} /></Card>
              <Card title="Reviews"><p className="muted">Reviews are published per lesson. Open a lesson to read them.</p></Card>
            </div>
            <div className="stack">
              <Card title="Teaches"><div className="tags">{[...(t.subjects || []), ...(t.examinationTypes || [])].map((s: any, i: number) => <span key={`${s.id}-${i}`} className="chip">{s.name}</span>)}</div>{t.hourlyRate != null ? <p><strong>{money(t.hourlyRate, t.currency)}</strong> per hour</p> : null}</Card>
              <Card title="Weekly availability">{t.availability?.length ? <ul className="list">{t.availability.map((a: any, i: number) => <li key={i}><span>{weekday(a.dayOfWeek)}</span><span>{minutes(a.startMinute)}–{minutes(a.endMinute)} <small className="muted">{a.timezone}</small></span></li>)}</ul> : <p className="muted">Not provided.</p>}</Card>
              {t.publicEmail || t.publicPhone ? <Card title="Public contact">{t.publicEmail ? <p><a href={`mailto:${t.publicEmail}`}>{t.publicEmail}</a></p> : null}{t.publicPhone ? <p>{t.publicPhone}</p> : null}</Card> : null}
            </div>
          </div>
        </div>
      )}
    </Async>
  );
}

export function LessonDetailView({ id }: { id: string }) {
  const q = useApi(`/lessons/${id}`);
  return (
    <Async q={q}>
      {(l: any) => {
        const t = teacherOf(l);
        const objectives: string[] = l.learningObjectives || [];
        return (
          <div className="stack">
            <div><h1>{l.title || 'Lesson'}</h1><div className="tags">{[pick(l, 'subject.name'), l.format && label(l.format), l.deliveryMode && label(l.deliveryMode)].filter(Boolean).map((x: any) => <span key={x} className="chip">{x}</span>)}</div>{t.id ? <p>Taught by <Link href={`/teachers/${t.id}`}>{t.name || 'view teacher profile'}</Link></p> : null}</div>
            <div className="grid-main">
              <div className="stack">
                <Card title="About this lesson"><p style={{ whiteSpace: 'pre-line' }}>{l.description || 'No description provided.'}</p>{objectives.length ? <><h3>What you will work on</h3><ul>{objectives.map((o) => <li key={o}>{o}</li>)}</ul></> : null}</Card>
                <Card title="Reviews"><Reviews lessonId={l.id} /></Card>
              </div>
              <Card title="Book this lesson">
                <p className="price">{l.price != null ? money(l.price, l.currency) : '—'}</p>
                <ul className="list">
                  <li><span><FiClock /> Duration</span><span>{l.durationMinutes ? `${l.durationMinutes} minutes` : '—'}</span></li>
                  <li><span><FiUsers /> Class size</span><span>{l.maxStudents ?? '—'}</span></li>
                  <li><span><FiMonitor /> Approval</span><span>{l.requiresTeacherApproval ? 'Teacher approves' : l.requiresTeacherApproval === false ? 'Not required' : '—'}</span></li>
                </ul>
                <BookingBox lesson={l} />
              </Card>
            </div>
          </div>
        );
      }}
    </Async>
  );
}

export function planFeatures(p: any): any[] { return p?.features?.length ? p.features : p?.benefits || []; }
export const interval = (p: any) => (p.billingInterval === 'ONE_TIME' ? 'one-time' : `per ${p.intervalCount > 1 ? p.intervalCount + ' × ' : ''}${label(p.billingInterval).toLowerCase()}`);

export function PlanCards({ action }: { action?: (p: any) => any }) {
  const { user } = useAuth();
  const q = useApi('/plans', { limit: 20 });
  return (
    <Async q={q} isEmpty={(d: any) => !asList(d).length} empty={<Empty title="No plans published" text="Subscription plans will appear here once they are published." />}>
      {(d: any) => (
        <div className="grid">
          {asList(d).map((p) => (
            <Card key={p.id}>
              <h3>{p.name}</h3>
              <p className="muted">{p.description}</p>
              <p className="price">{p.isFree || Number(p.price) === 0 ? 'Free' : money(p.price, p.currency)} <small>{p.isFree ? '' : interval(p)}</small></p>
              {p.trialDays ? <p className="badge badge-info">{p.trialDays}-day trial</p> : null}
              <ul className="list">
                {planFeatures(p).map((f: any) => (
                  <li key={f.featureKey}><span>{f.isEnabled ? <FiCheck aria-label="Included" /> : '—'} {label(f.featureKey)}</span><span className="muted">{!f.isEnabled ? 'Not included' : f.isUnlimited ? 'Unlimited' : f.limitValue != null ? `Up to ${f.limitValue}` : 'Included'}</span></li>
                ))}
              </ul>
              {action ? action(p) : (
                <Button href={!user ? `/register?next=${encodeURIComponent(`/student/subscription?plan=${p.id}`)}` : user.role === 'STUDENT' ? `/student/subscription?plan=${p.id}` : '/pricing'} disabled={!!user && user.role !== 'STUDENT'}>
                  {user && user.role !== 'STUDENT' ? 'Student accounts only' : 'Choose plan'}
                </Button>
              )}
            </Card>
          ))}
        </div>
      )}
    </Async>
  );
}

export function LeaderboardView() {
  const [f, setF] = useState<any>({ scope: 'weekly', page: 1 });
  const q = useApi('/leaderboards', { scope: f.scope || 'weekly', page: f.page, limit: 20 });
  return (
    <div className="stack">
      <Filters values={f} onChange={setF} fields={[{ name: 'scope', label: 'Period', options: [['daily', 'Today'], ['weekly', 'This week'], ['monthly', 'This month'], ['all_time', 'All time']] }]} />
      <Card>
        <Async q={q}>
          {(d: any) => (
            <>
              {d.currentUser ? <Alert>{d.currentUser.optedOut || d.currentUser.hidden ? 'You are hidden from public rankings.' : d.currentUser.rank ? `Your rank: #${d.currentUser.rank} with ${d.currentUser.score} points.` : 'You are not ranked in this period yet.'}</Alert> : null}
              {d.entries?.length ? (
                <ul className="list">{d.entries.map((e: any) => (
                  <li key={`${e.rank}-${e.displayName}`}><strong>#{e.rank}</strong><div className="person grow"><Avatar name={e.displayName} src={e.avatarUrl} /><span>{e.displayName} {e.isCurrentUser ? <Badge value="You" /> : null}</span></div><strong>{e.score}</strong></li>
                ))}</ul>
              ) : <Empty title="No rankings yet" text="Complete practice sets and challenges to earn points and appear here." />}
              <Pagination meta={d.meta} page={f.page} onPage={(page: number) => setF({ ...f, page })} />
            </>
          )}
        </Async>
      </Card>
    </div>
  );
}
