'use client';
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { FiAlertCircle, FiInbox, FiLock, FiTool, FiX, FiChevronLeft, FiChevronRight } from 'react-icons/fi';
import { fmtDate, label } from '@/lib/format';

export function Button({ variant = 'primary', size, href, busy, children, className = '', ...rest }: any) {
  const cls = `btn btn-${variant}${size ? ` btn-${size}` : ''} ${className}`;
  if (href && !rest.disabled) return <Link href={href} className={cls} {...rest}>{children}</Link>;
  return (
    <button type="button" {...rest} className={cls} disabled={rest.disabled || busy} aria-busy={busy || undefined}>
      {busy ? <span className="spinner" aria-hidden /> : null}{children}
    </button>
  );
}

export function Card({ title, action, children, className = '' }: any) {
  return (
    <section className={`card ${className}`}>
      {title || action ? <header className="card-head">{title ? <h2>{title}</h2> : <span />}{action}</header> : null}
      {children}
    </section>
  );
}

export function PageHeader({ title, subtitle, actions, crumbs }: any) {
  return (
    <div className="page-head">
      <div>
        {crumbs ? (
          <nav className="crumbs" aria-label="Breadcrumb">
            {crumbs.map(([text, href]: any, i: number) => <span key={i}>{href ? <Link href={href}>{text}</Link> : text}</span>)}
          </nav>
        ) : null}
        <h1>{title}</h1>
        {subtitle ? <p className="muted">{subtitle}</p> : null}
      </div>
      {actions ? <div className="row">{actions}</div> : null}
    </div>
  );
}

const TONES: Record<string, string> = {
  ok: 'ACTIVE APPROVED PUBLISHED CONFIRMED COMPLETED SUCCESSFUL VERIFIED GRADED AVAILABLE PAID NOT_REQUIRED PROCESSED',
  warn: 'PENDING PENDING_PAYMENT PENDING_REVIEW PENDING_VERIFICATION IN_REVIEW IN_PROGRESS PROCESSING SCHEDULED NEEDS_CORRECTION UNDER_REVIEW PAST_DUE HELD RESCHEDULED PARTIALLY_REFUNDED QUEUED INFORMATION_REQUESTED UNVERIFIED',
  bad: 'REJECTED FAILED CANCELLED SUSPENDED DISABLED EXPIRED SPAM MISMATCH NO_SHOW ABANDONED DISQUALIFIED',
};
export function Badge({ value, tone }: any) {
  const t = tone || Object.keys(TONES).find((k) => TONES[k].split(' ').includes(String(value))) || 'info';
  return <span className={`badge badge-${t}`}>{label(value)}</span>;
}

export function StatCard({ label: text, value, hint, icon, tone = 'blue', href }: any) {
  const body = (
    <>
      {icon ? <span className={`stat-icon tone-${tone}`} aria-hidden>{icon}</span> : null}
      <span className="stat-body"><span className="stat-label">{text}</span><strong>{value ?? '—'}</strong>{hint ? <small>{hint}</small> : null}</span>
    </>
  );
  return href ? <Link href={href} className={`stat tint-${tone}`}>{body}</Link> : <div className={`stat tint-${tone}`}>{body}</div>;
}

export function Loading({ lines = 3, text = 'Loading…' }: any) {
  return (
    <div className="skeletons" role="status" aria-label={text}>
      {Array.from({ length: lines }).map((_, i) => <div key={i} className="skeleton" />)}
    </div>
  );
}

export function Empty({ title = 'Nothing here yet', text, action, icon }: any) {
  return (
    <div className="state">
      <span className="state-icon" aria-hidden>{icon || <FiInbox />}</span>
      <h3>{title}</h3>
      {text ? <p>{text}</p> : null}
      {action}
    </div>
  );
}

export function ErrorBox({ error, onRetry }: any) {
  const denied = error?.status === 401 || error?.status === 403;
  return (
    <div className="state state-error" role="alert">
      <span className="state-icon" aria-hidden>{denied ? <FiLock /> : <FiAlertCircle />}</span>
      <h3>{error?.status === 401 ? 'Sign in required' : error?.status === 403 ? 'Access not permitted' : error?.status === 404 ? 'Not found' : 'Could not load this'}</h3>
      <p>{error?.message}</p>
      <div className="row center">
        {error?.status === 401 ? <Button href="/login">Sign in</Button> : null}
        {onRetry ? <Button variant="secondary" onClick={onRetry}>Try again</Button> : null}
      </div>
    </div>
  );
}

/** Renders the loading / error / empty / success states of a useApi result. */
export function Async({ q, isEmpty, empty, lines, children }: any) {
  if (q.error) return <ErrorBox error={q.error} onRetry={q.reload} />;
  if (q.data === undefined) return q.loading ? <Loading lines={lines} /> : null;
  if (isEmpty?.(q.data)) return empty || <Empty />;
  return children(q.data);
}

/** A feature the backend does not (fully) support. States it plainly and records the contract needed. */
export function Unavailable({ title, reason, needs, children }: any) {
  return (
    <div className="dependency" data-dependency>
      <span className="state-icon" aria-hidden><FiTool /></span>
      <div>
        <h3>{title}</h3>
        <p>{reason}</p>
        {needs ? <details><summary>Backend support needed</summary><ul>{needs.map((n: string) => <li key={n}><code>{n}</code></li>)}</ul></details> : null}
        {children}
      </div>
    </div>
  );
}

export function Alert({ tone = 'info', children }: any) {
  return <div className={`alert alert-${tone}`} role={tone === 'bad' ? 'alert' : 'status'}>{children}</div>;
}

export function Modal({ title, onClose, children, wide }: any) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close.current();
      if (e.key !== 'Tab' || !ref.current) return;
      const els = ref.current.querySelectorAll<HTMLElement>('a[href],button:not(:disabled),input,select,textarea');
      if (!els.length) return;
      const first = els[0], last = els[els.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', key);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', key); document.body.style.overflow = ''; before?.focus?.(); };
  }, []);
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal${wide ? ' modal-wide' : ''}`} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref}>
        <header className="card-head"><h2>{title}</h2><button className="icon-btn" onClick={onClose} aria-label="Close"><FiX /></button></header>
        {children}
      </div>
    </div>
  );
}

const ToastContext = createContext<(msg: string, tone?: string) => void>(() => {});
export const useToast = () => useContext(ToastContext);
export function ToastProvider({ children }: any) {
  const [items, setItems] = useState<{ id: number; msg: string; tone: string }[]>([]);
  const push = useRef((msg: string, tone = 'ok') => {
    const id = Date.now() + Math.random();
    setItems((s) => [...s, { id, msg, tone }]);
    setTimeout(() => setItems((s) => s.filter((t) => t.id !== id)), 5000);
  }).current;
  return (
    <ToastContext.Provider value={push}>
      {children}
      <div className="toasts" aria-live="polite">{items.map((t) => <div key={t.id} className={`toast toast-${t.tone}`}>{t.msg}</div>)}</div>
    </ToastContext.Provider>
  );
}

/** Button that asks for confirmation before running an action, and reports the outcome. */
export function ActionButton({ run, confirm, title, success = 'Done.', onDone, children, variant = 'secondary', size = 'sm', reason, ...rest }: any) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [text, setText] = useState('');
  async function go() {
    if (busy) return;
    setBusy(true);
    try { await run(text.trim() || undefined); toast(success); setOpen(false); setText(''); onDone?.(); }
    catch (e: any) { toast(e.message, 'bad'); }
    finally { setBusy(false); }
  }
  return (
    <>
      <Button variant={variant} size={size} busy={busy && !open} onClick={() => (confirm || reason ? setOpen(true) : go())} {...rest}>{children}</Button>
      {open ? (
        <Modal title={title || 'Please confirm'} onClose={() => !busy && setOpen(false)}>
          {confirm ? <p>{confirm}</p> : null}
          {reason ? <label className="field"><span>{reason} (optional)</span><textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} /></label> : null}
          <div className="row end">
            <Button variant="ghost" onClick={() => setOpen(false)} disabled={busy}>Go back</Button>
            <Button variant={variant === 'danger' ? 'danger' : 'primary'} busy={busy} onClick={go}>Confirm</Button>
          </div>
        </Modal>
      ) : null}
    </>
  );
}

export function Pagination({ meta, page, onPage }: any) {
  const total = meta?.totalPages ?? 1;
  if (total <= 1) return null;
  return (
    <nav className="pagination" aria-label="Pagination">
      <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)}><FiChevronLeft /> Previous</Button>
      <span>Page {page} of {total}</span>
      <Button variant="secondary" size="sm" disabled={page >= total} onClick={() => onPage(page + 1)}>Next <FiChevronRight /></Button>
    </nav>
  );
}

/** Table on wide screens, stacked cards on phones (see .table in globals.css). */
export function Table({ rows, columns, empty }: any) {
  if (!rows.length) return empty || <Empty title="No records" text="Nothing matches yet." />;
  return (
    <div className="table-wrap">
      <table className="table">
        <thead><tr>{columns.map((c: any) => <th key={c.header}>{c.header}</th>)}</tr></thead>
        <tbody>
          {rows.map((row: any, i: number) => (
            <tr key={row.id || row.reference || i}>
              {columns.map((c: any) => <td key={c.header} data-label={c.header}><div>{c.cell ? c.cell(row) : String(row[c.key] ?? '—')}</div></td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const HIDDEN = /password|hash|secret|token|passcode/i;
/** Shows whatever fields a record returned, for responses the API reference types only as `object`. */
export function RecordView({ record, omit = [] }: any) {
  const show = (v: any): any => {
    if (v === null || v === undefined || v === '') return '—';
    if (typeof v === 'boolean') return v ? 'Yes' : 'No';
    if (Array.isArray(v)) return v.length ? <ul className="plain">{v.slice(0, 25).map((x, i) => <li key={i}>{show(x)}</li>)}</ul> : '—';
    if (typeof v === 'object') {
      return v.name || v.title ? (v.name || v.title) : <dl className="nested">{Object.entries(v).filter(([k]) => !HIDDEN.test(k)).map(([k, x]) => <div key={k}><dt>{words(k)}</dt><dd>{show(x)}</dd></div>)}</dl>;
    }
    if (typeof v === 'string' && /^\d{4}-\d\d-\d\dT/.test(v)) return fmtDate(v, true);
    return String(v);
  };
  const words = (k: string) => label(k.replace(/([a-z])([A-Z])/g, '$1 $2'));
  const entries = Object.entries(record || {}).filter(([k]) => !HIDDEN.test(k) && !omit.includes(k));
  if (!entries.length) return <p className="muted">No details returned.</p>;
  return <dl className="record">{entries.map(([k, v]) => <div key={k}><dt>{words(k)}</dt><dd>{show(v)}</dd></div>)}</dl>;
}

export function Tabs({ tabs, value, onChange }: any) {
  return (
    <div className="tabs" role="tablist">
      {tabs.map(([id, text]: any) => (
        <button key={id} role="tab" aria-selected={value === id} className={value === id ? 'on' : ''} onClick={() => onChange(id)}>{text}</button>
      ))}
    </div>
  );
}
