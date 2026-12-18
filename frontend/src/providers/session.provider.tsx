import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { startAuthentication } from '@simplewebauthn/browser';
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
  /** Resolves `requiresSecondFactor` when the password was right but a code is still needed. */
  loginPassword: (username: string, password: string, extra?: { totp?: string; recoveryCode?: string }) => Promise<{ requiresSecondFactor: boolean }>;
  /** Discoverable-credential WebAuthn sign-in. */
  loginPasskey: () => Promise<void>;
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
      const me = await api.get<Me>('/auth/getCurrentUser');
      setState({ status: 'authed', me });
    } catch (err) {
      if (err instanceof ApiError && err.code === 'AUTH_SETUP_REQUIRED') {
        setState({ status: 'first-run' });
        return;
      }
      // Session expired / never logged in -> check first-run
      try {
        const fr = await api.get<FirstRunStatus>('/auth/getSignupStatus');
        setState({ status: fr.required ? 'first-run' : 'anon' });
      } catch {
        setState({ status: 'anon' });
      }
    }
  }, []);

  // StrictMode runs effects twice in development. The ref makes the session
  // check run once per page load, so /auth/getCurrentUser is not sent twice.
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void refresh();
  }, [refresh]);

  const loginPassword = useCallback<Ctx['loginPassword']>(async (username, password, extra = {}) => {
    const res = await api.post<{ requiresSecondFactor?: boolean }>('/auth/login', { identifier: username, password, ...extra });
    if (res?.requiresSecondFactor) return { requiresSecondFactor: true };
    await refresh();
    return { requiresSecondFactor: false };
  }, [refresh]);

  const loginPasskey = useCallback(async () => {
    const start = await api.post<{ challengeId: string; options: Parameters<typeof startAuthentication>[0] }>('/auth/startPasskeyLogin');
    const response = await startAuthentication(start.options);
    await api.post('/auth/finishPasskeyLogin', { challengeId: start.challengeId, response });
    await refresh();
  }, [refresh]);

  const logout = useCallback(async () => {
    await api.post('/auth/logout');
    setState({ status: 'anon' });
  }, []);

  const firstRun = useCallback<Ctx['firstRun']>(async (input) => {
    await api.post('/auth/signup', input);
    await refresh();
  }, [refresh]);

  const value = useMemo<Ctx>(() => ({ state, refresh, loginPassword, loginPasskey, logout, firstRun }), [state, refresh, loginPassword, loginPasskey, logout, firstRun]);
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): Ctx {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession must be used within SessionProvider');
  return ctx;
}
