import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { api, ApiError } from '../lib/api';

export type Me = {
  id: string;
  username: string;
  fullName: string | null;
  email: string | null;
  totpEnabled?: boolean;
};

export type FirstRunStatus = { required: boolean };

type SessionState =
  | { status: 'loading' }
  | { status: 'first-run' }
  | { status: 'anon' }
  | { status: 'authed'; me: Me };

type Ctx = {
  state: SessionState;
  refresh: () => Promise<void>;
  loginPassword: (username: string, password: string, extra?: { totp?: string; recoveryCode?: string }) => Promise<void>;
  logout: () => Promise<void>;
  firstRun: (input: { username: string; password: string; fullName?: string; email?: string }) => Promise<void>;
};

const SessionContext = createContext<Ctx | undefined>(undefined);

/**
 * SessionProvider decides whether the app is in first-run (no account yet),
 * anon (no cookie / expired), or authed. The cookie is HttpOnly so the only
 * way to know is to call /auth/me; a 401 means "go to login", a first-run
 * check decides between first-run and login.
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SessionState>({ status: 'loading' });

  const refresh = useCallback(async () => {
    try {
      const me = await api.get<Me>('/auth/me');
      setState({ status: 'authed', me });
    } catch (err) {
      if (err instanceof ApiError && err.code === 'AUTH_SETUP_REQUIRED') {
        setState({ status: 'first-run' });
        return;
      }
      // Session expired / never logged in -> check first-run
      try {
        const fr = await api.get<FirstRunStatus>('/auth/first-run');
        setState({ status: fr.required ? 'first-run' : 'anon' });
      } catch {
        setState({ status: 'anon' });
      }
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const loginPassword = useCallback<Ctx['loginPassword']>(async (username, password, extra = {}) => {
    await api.post('/auth/login', { username, password, ...extra });
    await refresh();
  }, [refresh]);

  const logout = useCallback(async () => {
    await api.post('/auth/logout');
    setState({ status: 'anon' });
  }, []);

  const firstRun = useCallback<Ctx['firstRun']>(async (input) => {
    await api.post('/auth/first-run', input);
    await refresh();
  }, [refresh]);

  const value = useMemo<Ctx>(() => ({ state, refresh, loginPassword, logout, firstRun }), [state, refresh, loginPassword, logout, firstRun]);
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): Ctx {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession must be used within SessionProvider');
  return ctx;
}
