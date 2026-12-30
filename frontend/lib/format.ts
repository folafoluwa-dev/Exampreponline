/** Accepts the list shapes used by the API: bare arrays, {data,meta} and {items,meta}. */
export function asList(res: any): any[] {
  if (Array.isArray(res)) return res;
  if (Array.isArray(res?.data)) return res.data;
  if (Array.isArray(res?.items)) return res.items;
  return [];
}
/** First present value among candidate keys. Used where the API reference types a response only as `object`. */
export function pick(obj: any, ...keys: string[]): any {
  for (const k of keys) {
    const v = k.split('.').reduce((o, p) => (o == null ? o : o[p]), obj);
    if (v !== undefined && v !== null && v !== '') return v;
  }
  return undefined;
}
export function fmtDate(v: any, withTime = false) {
  if (!v) return '—';
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('en-NG', { dateStyle: 'medium', ...(withTime ? { timeStyle: 'short' } : {}) }).format(d);
}
export function money(amount: any, currency = 'NGN') {
  if (amount === null || amount === undefined || amount === '') return '—';
  const n = Number(amount);
  if (!Number.isFinite(n)) return '—';
  try { return new Intl.NumberFormat('en-NG', { style: 'currency', currency, maximumFractionDigits: n % 1 ? 2 : 0 }).format(n); }
  catch { return `${currency} ${n}`; }
}
export function num(v: any, suffix = '') {
  if (v === null || v === undefined || v === '') return '—';
  const n = Number(v);
  return Number.isFinite(n) ? `${Math.round(n * 100) / 100}${suffix}` : '—';
}
export function duration(seconds: any) {
  const s = Math.max(0, Math.floor(Number(seconds) || 0));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  const p = (x: number) => String(x).padStart(2, '0');
  return h ? `${h}:${p(m)}:${p(r)}` : `${p(m)}:${p(r)}`;
}
export function label(v: any) {
  if (v === undefined || v === null || v === '') return '—';
  return String(v).replace(/[_-]+/g, ' ').toLowerCase().replace(/^\w/, (c) => c.toUpperCase());
}
export function fullName(o: any) {
  return pick(o, 'fullName', 'displayName') || [o?.firstName, o?.lastName].filter(Boolean).join(' ') || o?.email || 'Unnamed';
}
export function initials(name: string) {
  return (name || '?').split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
}
/** Only allow http(s) URLs from backend data to become links. */
export function safeUrl(v: any): string | null {
  if (typeof v !== 'string') return null;
  try {
    const u = new URL(v, typeof window === 'undefined' ? 'http://localhost' : window.location.origin);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : null;
  } catch { return null; }
}
/** Post-login redirect targets must stay on this site. */
export function safeNext(v: string | null): string | null {
  return v && v.startsWith('/') && !v.startsWith('//') && !v.includes('\\') ? v : null;
}
export const homeFor = (role?: string) => (role === 'ADMIN' ? '/admin/dashboard' : role === 'TEACHER' ? '/teacher/dashboard' : '/student/dashboard');
