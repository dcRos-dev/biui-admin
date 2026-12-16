import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { authApi } from '../api/endpoints';
import {
  adoptSession,
  endSession,
  onSessionEvent,
  refreshSession,
  shareActivity,
} from '../api/http';
import type { AdminProfile, Session } from '../api/types';
import { IDLE_LIMIT_MS, REFRESH_MARGIN_MS } from '../config';
import { isIdle, refreshDelay } from '../lib/idle';

export type EndReason = 'IDLE' | 'EXPIRED' | null;

interface AuthState {
  status: 'loading' | 'anonymous' | 'authenticated';
  admin: AdminProfile | null;
  /** Why the session ended, for the sign-in screen. */
  endReason: EndReason;
  /** Opens the session (after the code, or after saving the recovery codes). */
  signIn: (session: Session) => void;
  logout: () => Promise<void>;
}

const Context = createContext<AuthState | null>(null);

const ACTIVITY_EVENTS = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const;
const ACTIVITY_SHARE_MS = 30_000;
const IDLE_CHECK_MS = 15_000;

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthState['status']>('loading');
  const [session, setSession] = useState<Session | null>(null);
  const [endReason, setEndReason] = useState<EndReason>(null);
  const lastActivity = useRef(Date.now());
  const lastShared = useRef(0);

  // A reload loses the token: the refresh cookie brings the session back.
  useEffect(() => {
    let alive = true;
    refreshSession().then(
      () => undefined,
      () => {
        if (alive) setStatus('anonymous');
      },
    );
    return () => {
      alive = false;
    };
  }, []);

  useEffect(
    () =>
      onSessionEvent((event) => {
        if (event.type === 'session') {
          setSession(event.session);
          setStatus('authenticated');
          setEndReason(null);
        } else if (event.type === 'ended') {
          setSession(null);
          setStatus('anonymous');
          setEndReason((previous) =>
            event.reason === 'EXPIRED' ? 'EXPIRED' : previous === 'IDLE' ? 'IDLE' : null,
          );
        } else {
          lastActivity.current = Math.max(lastActivity.current, event.at);
        }
      }),
    [],
  );

  // Renew the access token before it expires; end the session at its limit.
  const expiresIn = session?.expiresIn;
  const sessionEnd = session?.sessionExpiresAt;
  const accessToken = session?.accessToken;
  useEffect(() => {
    if (!accessToken || !expiresIn || !sessionEnd) return;
    const timers: number[] = [];
    timers.push(
      window.setTimeout(() => {
        refreshSession().catch(() => undefined);
      }, refreshDelay(expiresIn, REFRESH_MARGIN_MS)),
    );
    const untilEnd = Date.parse(sessionEnd) - Date.now();
    timers.push(window.setTimeout(() => endSession('EXPIRED'), Math.max(0, untilEnd)));
    return () => timers.forEach((id) => window.clearTimeout(id));
  }, [accessToken, expiresIn, sessionEnd]);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      // the local session ends anyway: the cookie expires on its own
    }
    endSession('LOGOUT');
  }, []);

  // Inactivity: 30 minutes without a click or key, in any tab.
  useEffect(() => {
    if (status !== 'authenticated') return;
    const touch = () => {
      const now = Date.now();
      lastActivity.current = now;
      if (now - lastShared.current > ACTIVITY_SHARE_MS) {
        lastShared.current = now;
        shareActivity(now);
      }
    };
    lastActivity.current = Date.now();
    ACTIVITY_EVENTS.forEach((name) => window.addEventListener(name, touch, { passive: true }));
    const timer = window.setInterval(() => {
      if (isIdle(lastActivity.current, Date.now(), IDLE_LIMIT_MS)) {
        setEndReason('IDLE');
        void logout();
      }
    }, IDLE_CHECK_MS);
    return () => {
      ACTIVITY_EVENTS.forEach((name) => window.removeEventListener(name, touch));
      window.clearInterval(timer);
    };
  }, [status, logout]);

  const value = useMemo<AuthState>(
    () => ({
      status,
      admin: session?.admin ?? null,
      endReason,
      signIn: (next) => adoptSession(next),
      logout,
    }),
    [status, session, endReason, logout],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useAuth(): AuthState {
  const value = useContext(Context);
  if (!value) throw new Error('AuthProvider is missing');
  return value;
}
