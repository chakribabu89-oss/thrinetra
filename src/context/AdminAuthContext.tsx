import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api } from '../lib/api';

export interface AdminUser {
  id: string;
  username: string;
  role: 'ADMIN';
  status: 'VERIFIED';
}

interface AdminSession {
  token: string;
  user: AdminUser;
}

interface AdminAuthValue {
  session: AdminSession | null;
  checking: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => void;
}

const STORAGE_KEY = 'thrinetra:admin-session';
const AdminAuthContext = createContext<AdminAuthValue | null>(null);

function loadSession(): AdminSession | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AdminSession;
    if (!parsed.token || parsed.user?.role !== 'ADMIN' || parsed.user?.status !== 'VERIFIED') return null;
    return parsed;
  } catch {
    return null;
  }
}

export function AdminAuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AdminSession | null>(loadSession);
  const [checking, setChecking] = useState(Boolean(loadSession()));

  useEffect(() => {
    if (!session) {
      setChecking(false);
      return;
    }
    let active = true;
    api.adminMe(session.token)
      .then((result) => {
        if (!active) return;
        if (result.user.role !== 'ADMIN' || result.user.status !== 'VERIFIED') throw new Error('Administrator access is no longer active.');
        setSession({ token: session.token, user: { id: result.user.id, username: result.user.username, role: 'ADMIN', status: 'VERIFIED' } });
      })
      .catch(() => {
        if (!active) return;
        sessionStorage.removeItem(STORAGE_KEY);
        setSession(null);
      })
      .finally(() => { if (active) setChecking(false); });
    return () => { active = false; };
  }, [session?.token]);

  const login = useCallback(async (username: string, password: string) => {
    const result = await api.adminLogin(username.trim(), password);
    if (result.user.role !== 'ADMIN' || result.user.status !== 'VERIFIED') {
      throw new Error('This account is not an active THRINETRA administrator.');
    }
    const nextSession: AdminSession = {
      token: result.token,
      user: { id: result.user.id, username: result.user.username, role: 'ADMIN', status: 'VERIFIED' },
    };
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(nextSession));
    setChecking(false);
    setSession(nextSession);
  }, []);

  const logout = useCallback(() => {
    sessionStorage.removeItem(STORAGE_KEY);
    setSession(null);
    setChecking(false);
  }, []);

  const value = useMemo(() => ({ session, checking, login, logout }), [session, checking, login, logout]);
  return <AdminAuthContext.Provider value={value}>{children}</AdminAuthContext.Provider>;
}

export function useAdminAuth() {
  const context = useContext(AdminAuthContext);
  if (!context) throw new Error('useAdminAuth must be used inside AdminAuthProvider');
  return context;
}
