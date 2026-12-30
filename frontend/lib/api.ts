import { API_URL, CSRF_HEADER } from './config';

export type Query = Record<string, string | number | boolean | undefined | null>;
export type Options = { method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'; body?: unknown; form?: FormData; query?: Query; retry?: boolean };

export class ApiError extends Error {
  status: number;
  details: string[];
  constructor(status: number, message: string, details: string[] = []) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

const CSRF_KEY = 'epo.csrf';
let csrfMemory = '';
export function setCsrf(token: string) {
  csrfMemory = token || '';
  try { token ? sessionStorage.setItem(CSRF_KEY, token) : sessionStorage.removeItem(CSRF_KEY); } catch {}
}
function getCsrf() {
  if (csrfMemory) return csrfMemory;
  try { return sessionStorage.getItem(CSRF_KEY) || ''; } catch { return ''; }
}

export function buildQuery(query?: Query) {
  const p = new URLSearchParams();
  Object.entries(query || {}).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '') p.set(k, String(v)); });
  const s = p.toString();
  return s ? `?${s}` : '';
}

async function send(path: string, o: Options) {
  const method = o.method || 'GET';
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (o.body !== undefined) headers['Content-Type'] = 'application/json';
  if (method !== 'GET' && getCsrf()) headers[CSRF_HEADER] = getCsrf();
  try {
    return await fetch(`${API_URL}${path}${buildQuery(o.query)}`, {
      method, headers, credentials: 'include', cache: 'no-store',
      body: o.form || (o.body !== undefined ? JSON.stringify(o.body) : undefined),
    });
  } catch {
    throw new ApiError(0, 'Cannot reach the server. Check your connection and try again.');
  }
}

let refreshing: Promise<boolean> | null = null;
/** Single-flight: the refresh token rotates, so two parallel refreshes would revoke the session. */
export function refreshSession(): Promise<boolean> {
  if (!refreshing) {
    refreshing = (async () => {
      try {
        const res = await send('/auth/refresh', { method: 'POST' });
        if (!res.ok) return false;
        const data = await res.json().catch(() => null);
        if (data?.csrfToken) setCsrf(data.csrfToken);
        return true;
      } catch { return false; }
    })().finally(() => { refreshing = null; });
  }
  return refreshing;
}

const NO_REFRESH = ['/auth/login', '/auth/refresh', '/auth/register', '/auth/reset-password', '/auth/verify-email'];

export async function api<T = any>(path: string, o: Options = {}): Promise<T> {
  let res = await send(path, o);
  if (res.status === 401 && o.retry !== false && !NO_REFRESH.includes(path) && (await refreshSession())) res = await send(path, o);
  if (res.status === 204) return undefined as T;
  const text = await res.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = null; }
  if (!res.ok) {
    const raw = data?.message;
    const details: string[] = Array.isArray(raw) ? raw.map(String) : [];
    const fallback = res.status === 429 ? 'Too many requests. Please wait a moment and try again.'
      : res.status >= 500 ? 'The server had a problem. Please try again.' : `Request failed (${res.status}).`;
    throw new ApiError(res.status, details.length ? details.join('. ') : typeof raw === 'string' ? raw : fallback, details);
  }
  if (text && data === null && text.trim() !== 'null') throw new ApiError(res.status, 'The server sent an unexpected response.');
  return data as T;
}

/** Opens a protected file (documents, scan pages) using the session cookie. */
export async function openProtectedFile(path: string) {
  let res = await send(path, {});
  if (res.status === 401 && (await refreshSession())) res = await send(path, {});
  if (!res.ok) throw new ApiError(res.status, 'The file could not be opened.');
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url; a.download = ''; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
