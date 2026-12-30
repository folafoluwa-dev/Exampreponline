/* Stand-in for next/navigation, used only by the local preview build. */
import { createContext, useContext, useEffect, useMemo, useState } from 'react';
export const ParamsContext = createContext<Record<string, string>>({});
const listeners = new Set<() => void>();
export function navigate(href: string, replace = false) {
  history[replace ? 'replaceState' : 'pushState'](null, '', href);
  listeners.forEach((l) => l());
  window.scrollTo(0, 0);
}
export function useLocationKey() {
  const [key, setKey] = useState(location.pathname + location.search);
  useEffect(() => {
    const on = () => setKey(location.pathname + location.search);
    listeners.add(on); window.addEventListener('popstate', on); on();
    return () => { listeners.delete(on); window.removeEventListener('popstate', on); };
  }, []);
  return key;
}
const router = { push: (h: string) => navigate(h), replace: (h: string) => navigate(h, true), back: () => history.back(), refresh: () => {}, prefetch: () => {} };
export const useRouter = () => router;
export const usePathname = () => useLocationKey().split('?')[0];
export function useSearchParams() {
  const q = useLocationKey().split('?')[1] || '';
  return useMemo(() => new URLSearchParams(q), [q]);
}
export function useParams<T = Record<string, string>>() { return useContext(ParamsContext) as unknown as T; }
export function notFound(): never { throw new Error('NOT_FOUND'); }
export function redirect(h: string) { navigate(h, true); }
