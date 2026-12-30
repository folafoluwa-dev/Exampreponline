'use client';
import Link from 'next/link';
import { FiMonitor, FiBarChart2, FiArchive, FiVideo, FiTarget, FiCalendar, FiArrowRight, FiShield } from 'react-icons/fi';
import { useApi } from '@/lib/hooks';
import { asList } from '@/lib/format';
import { EXAMS } from '@/lib/exams';
import { FAQS } from '@/lib/faq';
import { LessonCard, PlanCards, TeacherCard } from '@/components/catalog';
import { Button } from '@/components/ui';

const FEATURES = [
  [FiMonitor, 'Computer-based tests', 'Timed attempts with question navigation and review flags. The server keeps the clock.'],
  [FiArchive, 'Past questions', 'Browse published questions by examination, subject and year.'],
  [FiBarChart2, 'Progress insights', 'See scores, strong subjects and areas to revisit from your completed attempts.'],
  [FiCalendar, 'Study plans', 'Set a target and break your revision into dated tasks.'],
  [FiTarget, 'Challenges', 'Join scheduled challenges, earn points and badges.'],
  [FiVideo, 'Teacher-led lessons', 'Book lessons offered by verified teachers.'],
] as const;

export default function Home() {
  const teachers = useApi('/teachers', { page: 1, limit: 3 });
  const lessons = useApi('/lessons', { page: 1, limit: 3 });
  const t = asList(teachers.data), l = asList(lessons.data);
  return (
    <>
      <section className="hero">
        <div className="wrap">
          <div>
            <span className="eyebrow">JAMB · WAEC · NECO · POST-UTME</span>
            <h1>Prepare with practice.<br />Sit your exam with <span>confidence.</span></h1>
            <p>Timed computer-based tests, past questions, clear performance insights and teacher-led lessons, in one place for Nigerian candidates.</p>
            <div className="row"><Button variant="accent" size="lg" href="/register">Create free account <FiArrowRight /></Button><Button variant="outline-light" size="lg" href="/examinations">Explore examinations</Button></div>
          </div>
          <div className="hero-art" aria-hidden>
            <div className="hero-screen">
              <div className="row between"><strong>Practice test</strong><span className="badge badge-info">Interface preview</span></div>
              <div className="bar" style={{ margin: '14px 0' }}><span style={{ width: '40%' }} /></div>
              <p>Your question appears here, one at a time.</p>
              {['A', 'B', 'C', 'D'].map((k) => <div key={k} className={`opt${k === 'B' ? ' pick' : ''}`}><b>{k}</b> Answer option</div>)}
            </div>
            <div className="hero-chip"><FiShield /> Answers saved as you go</div>
          </div>
        </div>
      </section>
      <div className="wrap">
        <div className="hero-panel">
          {EXAMS.map((e) => <Link key={e.slug} href={`/examinations/${e.slug}`}><strong>{e.name}</strong><span>{e.long} <FiArrowRight /></span></Link>)}
        </div>
      </div>
      <section className="section">
        <div className="wrap">
          <h2>Everything your revision needs</h2>
          <p className="lead">Practise, find the gaps, and close them.</p>
          <div className="grid grid-3">{FEATURES.map(([Icon, title, text]) => <div className="card" key={title}><span className="feature-icon"><Icon /></span><h3>{title}</h3><p className="muted">{text}</p></div>)}</div>
        </div>
      </section>
      <section className="section dark">
        <div className="wrap">
          <h2>How it works</h2>
          <p className="lead">Four steps from sign-up to a clearer picture of where you stand.</p>
          <ol className="steps">
            {[['Create your account', 'Register and verify your email address.'], ['Choose your examination', 'Pick the examination and subjects you are preparing for.'], ['Practise and test', 'Work through practice sets and timed mock exams.'], ['Review and improve', 'Study your results and plan what to revise next.']].map(([h, p]) => <li key={h}><h3>{h}</h3><p>{p}</p></li>)}
          </ol>
        </div>
      </section>
      {t.length ? <section className="section alt"><div className="wrap"><div className="row between"><h2 className="section-title">Meet our teachers</h2><Link href="/teachers">View all</Link></div><div className="grid">{t.map((x) => <TeacherCard key={x.id} t={x} />)}</div></div></section> : null}
      {l.length ? <section className="section"><div className="wrap"><div className="row between"><h2 className="section-title">Lessons you can book</h2><Link href="/lessons">View all</Link></div><div className="grid">{l.map((x) => <LessonCard key={x.id} l={x} />)}</div></div></section> : null}
      <section className="section alt"><div className="wrap"><h2>Plans</h2><p className="lead">Prices and entitlements are shown exactly as published.</p><PlanCards /></div></section>
      <section className="section">
        <div className="wrap faq">
          <h2>Common questions</h2>
          {FAQS.flatMap((s) => s.items.slice(0, 1)).map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}
          <p><Link href="/faq">Read all questions <FiArrowRight /></Link></p>
        </div>
      </section>
      <section className="section dark"><div className="wrap row between"><div><h2>Start preparing today</h2><p>Create a student account, or apply to teach.</p></div><div className="row"><Button variant="accent" href="/register">Get started</Button><Button variant="outline-light" href="/register/teacher">Teach with us</Button></div></div></section>
    </>
  );
}
