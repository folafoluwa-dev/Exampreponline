'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api, ApiError, Query, buildQuery } from './api';

/** GET with loading/error state. Pass null to skip. Stale responses are ignored. */
export function useApi<T = any>(path: string | null, query?: Query) {
  const key = path ? path + buildQuery(query) : null;
  const [state, setState] = useState<{ data: T | undefined; error: ApiError | null; loading: boolean; key: string | null }>(
    { data: undefined, error: null, loading: !!key, key });
  const seq = useRef(0);
  const load = useCallback(async () => {
    if (!key) { setState({ data: undefined, error: null, loading: false, key }); return; }
    const mine = ++seq.current;
    setState((s) => ({ data: s.key === key ? s.data : undefined, error: null, loading: true, key }));
    try {
      const data = await api<T>(key);
      if (mine === seq.current) setState({ data, error: null, loading: false, key });
    } catch (e) {
      if (mine === seq.current) setState({ data: undefined, error: e as ApiError, loading: false, key });
    }
  }, [key]);
  useEffect(() => { load(); return () => { seq.current++; }; }, [load]);
  const stale = state.key !== key;
  return { data: stale ? undefined : state.data, error: stale ? null : state.error, loading: stale ? !!key : state.loading, reload: load };
}

/** Runs a mutation, blocking duplicate submissions. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const lock = useRef(false);
  const run = useCallback(async <T,>(fn: () => Promise<T>, onDone?: (r: T) => void) => {
    if (lock.current) return false;
    lock.current = true; setBusy(true); setError(null);
    try { const r = await fn(); onDone?.(r); return true; }
    catch (e) { setError(e instanceof ApiError ? e : new ApiError(0, (e as Error).message)); return false; }
    finally { lock.current = false; setBusy(false); }
  }, []);
  return { run, busy, error, setError };
}
