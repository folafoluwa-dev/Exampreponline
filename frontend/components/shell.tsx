'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  FiMenu, FiX, FiHome, FiUser, FiBookOpen, FiEdit3, FiClock, FiBarChart2, FiArchive, FiBookmark, FiActivity, FiCalendar, FiTarget, FiAward,
  FiUsers, FiVideo, FiCreditCard, FiDollarSign, FiBell, FiSettings, FiShield, FiKey, FiLayers, FiList, FiHelpCircle, FiUpload, FiCpu,
  FiFileText, FiMonitor, FiMessageSquare, FiTrendingUp, FiPackage, FiRepeat, FiPieChart, FiCheckCircle, FiStar, FiLogOut, FiFolder, FiArrowRight,
} from 'react-icons/fi';
import { useAuth } from '@/lib/auth';
import { Avatar } from './avatar';
import { homeFor, initials } from '@/lib/format';
import { Button, ErrorBox, Loading, useToast } from './ui';

export function Logo({ light }: { light?: boolean }) {
  return (
    <Link href="/" className="logo" aria-label="ExamPrepOnline home">
      <img src={`/brand/lockup-${light ? 'white' : 'navy'}.png`} alt="ExamPrepOnline" width={190} height={35} />
    </Link>
  );
}

const PUBLIC_NAV = [['Examinations', '/examinations'], ['Lessons', '/lessons'], ['Teachers', '/teachers'], ['Pricing', '/pricing'], ['Blog', '/blog'], ['Leaderboard', '/leaderboard']];

export function PublicShell({ children }: any) {
  const path = usePathname();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  const on = (h: string) => (path === h || path.startsWith(h + '/') ? 'on' : '');
  return (
    <div className={`public${path === '/' ? ' public-home' : ''}`}>
      <a className="skip" href="#main">Skip to content</a>
      <header className="site-head">
        <div className="wrap">
          <Logo light />
          <nav className={open ? 'open' : ''} id="site-nav" aria-label="Main">
            {PUBLIC_NAV.map(([t, h]) => <Link key={h} href={h} className={on(h)}>{t}</Link>)}
            <div className="nav-cta">
              {user ? <Button variant="accent" href={homeFor(user.role)}>My dashboard</Button> : (
                <><Button variant="outline-light" href="/login">Log in</Button><Button variant="accent" href="/register">Get started</Button></>
              )}
            </div>
          </nav>
          <button className="icon-btn menu-btn" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="site-nav" aria-label="Menu">{open ? <FiX /> : <FiMenu />}</button>
        </div>
      </header>
      <main id="main">{children}</main>
      <footer className="site-foot">
        <div className="wrap foot-grid">
          <div><Logo light /><p>Preparation for JAMB, WAEC, NECO and POST-UTME: practice, computer-based tests and teacher-led lessons.</p></div>
          <div><h4>Examinations</h4>{[['JAMB', 'jamb'], ['WAEC', 'waec'], ['NECO', 'neco'], ['POST-UTME', 'post-utme']].map(([t, s]) => <Link key={s} href={`/examinations/${s}`}>{t}</Link>)}</div>
          <div><h4>Platform</h4><Link href="/about">About</Link><Link href="/pricing">Pricing</Link><Link href="/lessons">Lessons</Link><Link href="/register/teacher">Teach with us</Link></div>
          <div><h4>Help</h4><Link href="/faq">FAQ</Link><Link href="/contact">Contact</Link><Link href="/privacy-policy">Privacy policy</Link><Link href="/terms">Terms</Link></div>
        </div>
        <div className="wrap foot-base">Â© {new Date().getFullYear()} ExamPrepOnline. Independent of JAMB, WAEC, NECO and the institutions that set POST-UTME tests.</div>
      </footer>
    </div>
  );
}

export function PageBand({ eyebrow, title, text, children }: any) {
  return (
    <div className="band">
      <div className="wrap">
        {eyebrow ? <span className="eyebrow">{eyebrow}</span> : null}
        <h1>{title}</h1>
        {text ? <p>{text}</p> : null}
        {children}
      </div>
    </div>
  );
}

export function AuthShell({ title, subtitle, children, footer }: any) {
  return (
    <div className="auth">
      <aside>
        <Logo light />
        <div>
          <h2>Practise with purpose.<br />Walk into the hall ready.</h2>
          <ul>
            {['Computer-based practice with server-timed attempts', 'Review your results by subject and topic', 'Book lessons with verified teachers'].map((t) => <li key={t}><FiCheckCircle aria-hidden /> {t}</li>)}
          </ul>
        </div>
        <small>JAMB Â· WAEC Â· NECO Â· POST-UTME</small>
      </aside>
      <main id="main">
        <div className="auth-panel">
          <span className="auth-logo"><Logo /></span>
          <h1>{title}</h1>
          {subtitle ? <p className="muted">{subtitle}</p> : null}
          {children}
          {footer ? <div className="auth-foot">{footer}</div> : null}
        </div>
      </main>
    </div>
  );
}

const NAV: Record<string, [string, [string, string, any][]][]> = {
  STUDENT: [
    ['', [['Dashboard', '/student/dashboard', FiHome]]],
    ['Prepare', [['Examinations', '/student/examinations', FiBookOpen], ['Practice', '/student/practice', FiEdit3], ['Mock exams', '/student/mock-exams', FiClock], ['Past questions', '/student/past-questions', FiArchive], ['Bookmarks', '/student/bookmarks', FiBookmark], ['Study plan', '/student/study-plan', FiCalendar]]],
    ['Progress', [['Results', '/student/results', FiBarChart2], ['History', '/student/history', FiList], ['Analytics', '/student/analytics', FiActivity], ['Challenges', '/student/challenges', FiTarget], ['Leaderboard', '/student/leaderboard', FiTrendingUp], ['Achievements', '/student/achievements', FiAward]]],
    ['Lessons', [['Find teachers', '/student/teachers', FiUsers], ['My lessons', '/student/lessons', FiVideo]]],
    ['Account', [['Subscription', '/student/subscription', FiPackage], ['Payments', '/student/payments', FiCreditCard], ['Notifications', '/student/notifications', FiBell], ['Profile', '/student/profile', FiUser], ['Settings', '/student/settings', FiSettings]]],
  ],
  TEACHER: [
    ['', [['Dashboard', '/teacher/dashboard', FiHome]]],
    ['Teaching', [['Lessons', '/teacher/lessons', FiVideo], ['Bookings', '/teacher/bookings', FiList], ['Schedule', '/teacher/schedule', FiCalendar], ['Students', '/teacher/students', FiUsers], ['Reviews', '/teacher/reviews', FiStar], ['Earnings', '/teacher/earnings', FiDollarSign]]],
    ['Account', [['Profile', '/teacher/profile', FiUser], ['Verification', '/teacher/verification', FiCheckCircle], ['Notifications', '/teacher/notifications', FiBell], ['Settings', '/teacher/settings', FiSettings]]],
  ],
  ADMIN: [
    ['', [['Dashboard', '/admin/dashboard', FiHome]]],
    ['People', [['Users', '/admin/users', FiUsers], ['Roles', '/admin/roles', FiShield], ['Permissions', '/admin/permissions', FiKey], ['Teachers', '/admin/teachers', FiCheckCircle]]],
    ['Content', [['Examinations', '/admin/examinations', FiBookOpen], ['Subjects', '/admin/subjects', FiLayers], ['Topics', '/admin/topics', FiFolder], ['Question bank', '/admin/questions', FiHelpCircle], ['Import', '/admin/questions/import', FiUpload], ['AI extraction', '/admin/ai-extractions', FiCpu], ['Past papers', '/admin/past-papers', FiArchive], ['CBT exams', '/admin/cbt', FiMonitor], ['Lessons', '/admin/lessons', FiVideo]]],
    ['Publishing', [['Blog', '/admin/blog', FiFileText], ['Categories', '/admin/blog/categories', FiFolder], ['Comments', '/admin/blog/comments', FiMessageSquare]]],
    ['Engagement', [['Challenges', '/admin/challenges', FiTarget], ['Badges', '/admin/badges', FiAward], ['Leaderboards', '/admin/leaderboards', FiTrendingUp], ['Notifications', '/admin/notifications', FiBell]]],
    ['Finance', [['Plans', '/admin/plans', FiPackage], ['Payments', '/admin/payments', FiCreditCard], ['Subscriptions', '/admin/subscriptions', FiRepeat], ['Teacher earnings', '/admin/teacher-earnings', FiDollarSign]]],
    ['System', [['Reports', '/admin/reports', FiPieChart], ['Audit logs', '/admin/audit-logs', FiList], ['Settings', '/admin/settings', FiSettings]]],
  ],
};
const BOTTOM: Record<string, string[]> = {
  STUDENT: ['/student/dashboard', '/student/practice', '/student/mock-exams', '/student/results'],
  TEACHER: ['/teacher/dashboard', '/teacher/lessons', '/teacher/bookings', '/teacher/schedule'],
  ADMIN: ['/admin/dashboard', '/admin/users', '/admin/questions', '/admin/payments'],
};

/** Signed-in layout. The role check only shapes the UI; the API enforces permissions. */
export function DashboardShell({ role, children }: { role: 'STUDENT' | 'TEACHER' | 'ADMIN'; children: any }) {
  const { user, loading, offline, reload, logout } = useAuth();
  const path = usePathname();
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  useEffect(() => { setOpen(false); }, [path]);
  useEffect(() => {
    if (!loading && !user && !offline && !leaving) router.replace(`/login?next=${encodeURIComponent(path)}`);
  }, [loading, user, offline, leaving, path, router]);

  if (offline && !user) return <div className="center-page"><ErrorBox error={{ status: 0, message: 'We could not check your session. The server may be unavailable.' }} onRetry={reload} /></div>;
  if (loading || !user) return <div className="center-page"><Loading text="Checking your session" /></div>;
  if (user.role !== role) {
    return (
      <div className="center-page">
        <div className="state"><h3>This area is not available to your account</h3><p>You are signed in as a {user.role.toLowerCase()}.</p><Button href={homeFor(user.role)}>Go to your dashboard</Button></div>
      </div>
    );
  }
  const groups = NAV[role];
  const flat = groups.flatMap(([, items]) => items);
  const current = [...flat].sort((a, b) => b[1].length - a[1].length).find(([, h]) => path === h || path.startsWith(h + '/'))?.[1];
  const name = `${user.firstName} ${user.lastName}`.trim();
  const base = `/${role.toLowerCase()}`;
  // Live attempts hide the navigation so students are not pulled away mid-exam.
  const focused = path.startsWith('/student/cbt/attempt/');

  async function signOut() {
    setLeaving(true);
    try { await logout(); router.replace('/login'); } catch (e: any) { setLeaving(false); toast(e.message, 'bad'); }
  }
  return (
    <div className={`app${focused ? ' app-focus' : ''}`}>
      <a className="skip" href="#main">Skip to content</a>
      <header className="topbar">
        <button className="icon-btn menu-btn" onClick={() => setOpen(true)} aria-label="Open navigation" aria-expanded={open}><FiMenu /></button>
        <Logo />
        <span className="spacer" />
        {role !== 'ADMIN' ? <Link href={`${base}/notifications`} className="icon-btn" aria-label="Notifications"><FiBell /></Link> : <Link href="/admin/notifications" className="icon-btn" aria-label="Notification administration"><FiBell /></Link>}
        <details className="profile-menu" key={path}>
          <summary><Avatar name={name} src={user.avatarUrl} /><span className="who">{name}</span></summary>
          <div>
            <small>{user.email}</small>
            {role !== 'ADMIN' ? <><Link href={`${base}/profile`}><FiUser /> Profile</Link><Link href={`${base}/settings`}><FiSettings /> Settings</Link></> : <><Link href="/account/profile"><FiUser /> Profile</Link><Link href="/admin/settings"><FiSettings /> Platform settings</Link></>}
            <button onClick={signOut}><FiLogOut /> Sign out</button>
          </div>
        </details>
      </header>
      {open ? <div className="scrim" onClick={() => setOpen(false)} /> : null}
      <aside className={`sidebar${open ? ' open' : ''}`}>
        <div className="side-top"><Logo /><button className="icon-btn" onClick={() => setOpen(false)} aria-label="Close navigation"><FiX /></button></div>
        <nav aria-label={`${role.toLowerCase()} navigation`}>
          {groups.map(([group, items]) => (
            <div key={group}>
              {group ? <h4>{group}</h4> : null}
              {items.map(([text, href, Icon]) => <Link key={href} href={href} className={current === href ? 'on' : ''} aria-current={current === href ? 'page' : undefined}><Icon aria-hidden /> {text}</Link>)}
            </div>
          ))}
        </nav>
        {role === 'STUDENT' ? (
          <div className="side-promo"><strong>Ready for a timed run?</strong><p>Pick a mock exam and practise under exam conditions.</p><Button variant="accent" size="sm" href="/student/mock-exams">Start practising <FiArrowRight /></Button></div>
        ) : null}
      </aside>
      <main id="main" className="content">{children}</main>
      <nav className="bottom-nav" aria-label="Quick navigation">
        {BOTTOM[role].map((h) => { const [text, , Icon] = flat.find((i) => i[1] === h)!; return <Link key={h} href={h} className={current === h ? 'on' : ''}><Icon aria-hidden /><span>{text}</span></Link>; })}
        <button onClick={() => setOpen(true)}><FiMenu aria-hidden /><span>More</span></button>
      </nav>
    </div>
  );
}
