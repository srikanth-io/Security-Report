import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { startAuthentication } from '@simplewebauthn/browser';
import { useQueryClient } from '@tanstack/react-query';
import { messages } from '@security-report/content';
import { api, ApiError, onSessionEnded } from '../lib/api';
import { forgetDrafts, setDraftOwner } from '../lib/kept-draft';
import { useLiveUpdates } from '../lib/live-updates';
import { useToast } from './toast.provider';

export type Me = {
  id: string;
  username: string;
  fullName: string | null;
  email: string | null;
  totpEnabled?: boolean;
  /** Null until the person picks one. */
  theme: 'light' | 'dark' | 'system' | null;
  role: 'owner' | 'member';
  /** isHost: the company that runs this instance. */
  organization: { id: string; name: string; isHost: boolean };
};

export type FirstRunStatus = { required: boolean };

type SessionState =
  | { status: 'loading' }
  | { status: 'first-run' }
  | { status: 'anon' }
  /** The API did not answer, so whether someone is signed in is not known. */
  | { status: 'unreachable' }
  | { status: 'authed'; me: Me };

type SignUp = { username: string; password: string; fullName?: string; email?: string };

type Ctx = {
  state: SessionState;
  refresh: () => Promise<void>;
  /** Resolves `requiresSecondFactor` when the password was right but a code is still needed. */
  loginPassword: (username: string, password: string, extra?: { totp?: string; recoveryCode?: string }) => Promise<{ requiresSecondFactor: boolean }>;
  /** Discoverable-credential WebAuthn sign-in. */
  loginPasskey: () => Promise<void>;
  logout: () => Promise<void>;
  firstRun: (input: SignUp & { companyName?: string }) => Promise<void>;
  acceptInvite: (input: SignUp & { token: string }) => Promise<void>;
};

const SessionContext = createContext<Ctx | undefined>(undefined);

/**
 * SessionProvider decides whether the app is in first-run (no account yet),
 * anon (no cookie / expired), or authed. The cookie is HttpOnly so the only
 * way to know is to call /auth/getCurrentUser; a 401 means "go to login", a
 * first-run check decides between first-run and login. Any other failure means
 * the API is down, which must not look like being signed out.
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SessionState>({ status: 'loading' });
  const qc = useQueryClient();
  const toast = useToast();

  const refresh = useCallback(async () => {
    try {
      const me = await api.get<Me>('/auth/getCurrentUser');
      setDraftOwner(me.id);
      setState({ status: 'authed', me });
    } catch (err) {
      if (err instanceof ApiError && err.code === 'AUTH_SETUP_REQUIRED') {
        setState({ status: 'first-run' });
        return;
      }
      if (!(err instanceof ApiError) || err.status !== 401) {
        setState({ status: 'unreachable' });
        return;
      }
      // Session expired / never logged in -> check first-run
      try {
        const fr = await api.get<FirstRunStatus>('/auth/getSignupStatus');
        setState({ status: fr.required ? 'first-run' : 'anon' });
      } catch {
        setState({ status: 'unreachable' });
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

  // Leaves the signed-in app and drops everything it had loaded, so the next
  // person to sign in on this browser never sees the previous data.
  const leave = useCallback(() => {
    qc.clear();
    setState({ status: 'anon' });
  }, [qc]);

  const signedIn = state.status === 'authed';
  useLiveUpdates(signedIn);
  useEffect(() => {
    if (!signedIn) return;
    onSessionEnded(() => {
      onSessionEnded(null); // several reads fail together: act once
      leave();
      toast.info(messages.errorCodes.AUTH_SESSION_EXPIRED);
    });
    return () => onSessionEnded(null);
  }, [signedIn, leave, toast]);

  const loginPassword = useCallback<Ctx['loginPassword']>(async (username, password, extra = {}) => {
    const res = await api.post<{ requiresSecondFactor?: boolean }>('/auth/login', { identifier: username, password, ...extra });
    if (res?.requiresSecondFactor) return { requiresSecondFactor: true };
    await refresh();
    return { requiresSecondFactor: false };
  }, [refresh]);

  const loginPasskey = useCallback(async () => {
    const start = await api.post<{ challengeId: string; options: Parameters<typeof startAuthentication>[0]['optionsJSON'] }>('/auth/startPasskeyLogin');
    const response = await startAuthentication({ optionsJSON: start.options });
    await api.post('/auth/finishPasskeyLogin', { challengeId: start.challengeId, response });
    await refresh();
  }, [refresh]);

  const logout = useCallback(async () => {
    await api.post('/auth/logout');
    forgetDrafts();
    leave();
  }, [leave]);

  const firstRun = useCallback<Ctx['firstRun']>(async (input) => {
    await api.post('/auth/signup', input);
    await refresh();
  }, [refresh]);

  const acceptInvite = useCallback<Ctx['acceptInvite']>(async (input) => {
    await api.post('/auth/acceptInvite', input);
    await refresh();
  }, [refresh]);

  const value = useMemo<Ctx>(() => ({ state, refresh, loginPassword, loginPasskey, logout, firstRun, acceptInvite }), [state, refresh, loginPassword, loginPasskey, logout, firstRun, acceptInvite]);
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): Ctx {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession must be used within SessionProvider');
  return ctx;
}
