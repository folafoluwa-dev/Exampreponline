'use client';
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, setCsrf } from './api';

export type User = {
  id: string; role: 'STUDENT' | 'TEACHER' | 'ADMIN'; email: string; firstName: string; lastName: string;
  avatarUrl?: string | null; avatarMediaId?: string | null;
  phone?: string | null; status?: string; emailVerifiedAt?: string | null; permissions?: string[];
};
type Ctx = { user: User | null; loading: boolean; offline: boolean; reload: () => Promise<User | null>; logout: () => Promise<void> };
const AuthContext = createContext<Ctx>({ user: null, loading: true, offline: false, reload: async () => null, logout: async () => {} });

export function AuthProvider({ children }: { children: any }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);
  const reload = useCallback(async () => {
    try {
      const me = await api<User>('/auth/me');
      setUser(me); setOffline(false); return me;
    } catch (e: any) {
      setUser(null); setOffline(e?.status === 0 || e?.status >= 500); return null;
    } finally { setLoading(false); }
  }, []);
  const logout = useCallback(async () => {
    // Keep the user signed in locally if the server could not revoke the session.
    try { await api('/auth/logout', { method: 'POST' }); } catch (e: any) { if (e?.status !== 401) throw e; }
    setCsrf(''); setUser(null);
  }, []);
  useEffect(() => { reload(); }, [reload]);
  return <AuthContext.Provider value={{ user, loading, offline, reload, logout }}>{children}</AuthContext.Provider>;
}
export const useAuth = () => useContext(AuthContext);
