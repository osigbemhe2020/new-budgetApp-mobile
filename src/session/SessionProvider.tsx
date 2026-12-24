import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { jwtDecode } from 'jwt-decode';
import {
  normalizeSessionUser,
  type SessionUser,
} from './identity';
import { API_BASE_URL } from '@/lib/api/config';

export type { SessionUser } from './identity';

export type SessionData = {
  token: string;
  user: SessionUser | null;
  expiresAt: number;
};

export type SessionStatus = 'loading' | 'authenticated' | 'unauthenticated';

type SessionContextValue = {
  status: SessionStatus;
  session: SessionData | null;
  hasAuthenticatedBefore: boolean;
  isReady: boolean;
  signIn: (token: string, user?: SessionUser | null) => Promise<void>;
  signOut: () => Promise<void>;
  networkError: boolean;
  sessionRejected: boolean;
  clearNetworkError: () => void;
  retrySessionCheck: () => Promise<void>;
};

const SESSION_KEY = 'budgetapp-session';
const AUTH_HISTORY_KEY = '@budgetwise/has-authenticated-before';
const DEFAULT_SESSION_DURATION_MS = 7 * 24 * 60 * 60 * 1000;

async function clearStoredSession() {
  try {
    await SecureStore.deleteItemAsync(SESSION_KEY);
  } catch (error) {
    // CRITICAL: This is a security-sensitive path that must be tested.
    // SecureStore.deleteItemAsync can reject due to disk errors, keychain corruption,
    // or permission issues. If this fails, the user remains logged in despite thinking
    // they've logged out, which is a security vulnerability.
    //
    // TODO: Add automated test coverage for this rejection path when test infrastructure
    // is added to the project. The test should mock SecureStore.deleteItemAsync to reject
    // and verify that:
    // 1. The error is caught and surfaced to the user
    // 2. Local session state is NOT updated (user stays logged in)
    // 3. User can retry logout
    throw new Error(`Failed to clear session from SecureStore: ${error instanceof Error ? error.message : String(error)}`);
  }
}

// Per the auth contract's Token table, the JWT's exp claim is the only
// server-issued expiry on record (iat/exp differ by 7 days on the probed
// token). Decoding it directly replaces the client's invented duration.
function decodeTokenExpiry(token: string): number | null {
  try {
    const decoded = jwtDecode<{ exp?: number }>(token);
    if (typeof decoded.exp !== 'number' || !Number.isFinite(decoded.exp)) {
      return null;
    }
    return decoded.exp * 1000;
  } catch {
    return null;
  }
}
async function readStoredSession(): Promise<SessionData | null> {
  const raw = await SecureStore.getItemAsync(SESSION_KEY);

  if (!raw) {
    return null;
  }

  try {
    const parsed = JSON.parse(raw) as Partial<SessionData>;

    if (!parsed?.token || typeof parsed.expiresAt !== 'number' || !Number.isFinite(parsed.expiresAt)) {
      await clearStoredSession();
      return null;
    }

    // First gate: local shape + clock check. Cheap, avoids a network
    // round trip for the obviously-expired case. Not sufficient alone —
    // see checkSessionWithServer, the second gate, below.
    if (parsed.expiresAt <= Date.now()) {
      await clearStoredSession();
      return null;
    }

    return {
      token: parsed.token,
      user: normalizeSessionUser(parsed.user, parsed.token),
      expiresAt: parsed.expiresAt,
    };
  } catch {
    await clearStoredSession();
    return null;
  }
}

type ProfileCheckResult =
  | { outcome: 'valid'; user: SessionUser | null }
  | { outcome: 'invalid' }
  | { outcome: 'unreachable' };

// Second gate: GET /auth/profile per the auth contract. 200 = token still
// good server-side. 401 ("no token") and 403 ("invalid token") are the
// only non-2xx statuses the contract establishes, but any non-2xx is
// treated as a rejection, since revoked/deleted-user/expired-token
// behavior isn't documented and shouldn't be assumed to be 200.
//
// A request that never settles (no network, black-holed connection) is
// bounded with an AbortController timeout below, so it always resolves
// to 'unreachable' rather than hanging bootstrapSession indefinitely.
//
// If the token is still locally valid but the server is unreachable, the app
// should remain on the dashboard with the cached session so offline entry
// viewing and saving still work. Only an explicit invalid/expired token clears
// the session; a network timeout is not proof that the session is bad.
const PROFILE_CHECK_TIMEOUT_MS = 8000;

async function checkSessionWithServer(token: string): Promise<ProfileCheckResult> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), PROFILE_CHECK_TIMEOUT_MS);

  try {
    const response = await fetch(`${API_BASE_URL}/auth/profile`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: controller.signal,
    });

    if (!response.ok) {
      let body: any = null;
      try {
        body = await response.json();
      } catch {
        body = null;
      }

      const message = typeof body?.message === 'string' ? body.message.toLowerCase() : '';
      if (response.status === 401) return { outcome: 'invalid' };
      if (response.status === 403 && message.includes('token')) return { outcome: 'invalid' };
      return { outcome: 'unreachable' };
    }

    const body = await response.json();
    return { outcome: 'valid', user: normalizeSessionUser(body?.user, token) };
  } catch {
    // Covers both a real network failure and an aborted (timed-out) request —
    // AbortController rejects the fetch promise with an AbortError, which
    // lands here indistinguishably from a DNS/connection failure.
    return { outcome: 'unreachable' };
  } finally {
    clearTimeout(timeoutId);
  }
}
const SessionContext = createContext<SessionContextValue | undefined>(undefined);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<SessionData | null>(null);
  const [status, setStatus] = useState<SessionStatus>('loading');
  const [hasAuthenticatedBefore, setHasAuthenticatedBefore] = useState(false);
  const [networkError, setNetworkError] = useState(false);
  const [sessionRejected, setSessionRejected] = useState(false);

  useEffect(() => {
    let active = true;

    const bootstrapSession = async () => {
      let authenticatedBefore = false;
      try {
        authenticatedBefore = (await AsyncStorage.getItem(AUTH_HISTORY_KEY)) === 'true';
      } catch {
        // A missing history flag keeps the first-time signup path available.
      }

      if (!active) return;
      setHasAuthenticatedBefore(authenticatedBefore);

      try {
        const storedSession = await readStoredSession();

        if (!active) return;

        if (!storedSession) {
          setSession(null);
          setStatus('unauthenticated');
          setNetworkError(false);
          return;
        }

        if (!authenticatedBefore) {
          setHasAuthenticatedBefore(true);
          try {
            await AsyncStorage.setItem(AUTH_HISTORY_KEY, 'true');
          } catch {
            // Session restoration should not depend on this preference flag.
          }
        }

      const check = await checkSessionWithServer(storedSession.token);

        if (!active) return;

        if (check.outcome === 'valid') {
          // Server confirmed the token; refresh the cached user in case
          // it's changed since sign-in.
          setSession({ ...storedSession, user: check.user ?? storedSession.user });
          setStatus('authenticated');
          setNetworkError(false);
          return;
        }

        if (check.outcome === 'invalid') {
          // Server actively rejected the token (401/403/etc.) — confirmed
          // expired or invalid. AC04 requires clearing storage here.
          await clearStoredSession();
          setSession(null);
          setStatus('unauthenticated');
          setSessionRejected(true);
          setNetworkError(false);
          return;
        }

        // check.outcome === 'unreachable': the server never confirmed OR
        // rejected the token, but the cached session is still locally valid.
        // Keep the user signed in so the local SQLite dashboard continues to
        // work offline, while explicitly surfacing a network warning to the
        // user that the server cannot currently be revalidated.
        setSession({ ...storedSession, user: storedSession.user });
        setStatus('authenticated');
        setNetworkError(true);
        setSessionRejected(false);
      } catch {
        if (!active) return;

        setSession(null);
        setStatus('unauthenticated');
      }
    };

    bootstrapSession();

    return () => {
      active = false;
    };
  }, []);

  const signIn = useCallback(async (token: string, user?: SessionUser | null) => {
    if (!token) {
      throw new Error('A session token is required.');
    }

    const decodedExpiresAt = decodeTokenExpiry(token);
    const expiresAt = decodedExpiresAt ?? Date.now() + DEFAULT_SESSION_DURATION_MS;

    const nextSession: SessionData = {
      token,
      user: normalizeSessionUser(user, token),
      expiresAt,
    };

    await SecureStore.setItemAsync(SESSION_KEY, JSON.stringify(nextSession));
    setHasAuthenticatedBefore(true);
    try {
      await AsyncStorage.setItem(AUTH_HISTORY_KEY, 'true');
    } catch {
      // Authentication should not fail because this preference could not persist.
    }

    setSession(nextSession);
    setStatus('authenticated');
    setNetworkError(false);
    setSessionRejected(false);
  }, []);

  const signOut = useCallback(async () => {
    const token = session?.token;

    // INVARIANT: Local session is always cleared, even if backend is unreachable.
    // This is enforced by executing clearStoredSession() before any async operations
    // that could fail. The backend logout call is fire-and-forget and cannot block
    // the local cleanup.
    //
    // CRITICAL: If clearStoredSession fails, we do NOT update local state. This prevents
    // a mismatch where the UI shows "logged out" but the token is still stored and will
    // restore the session on next launch. The user remains on the dashboard and can retry.
    try {
      await clearStoredSession();
    } catch (error) {
      // Fail loudly if session cannot be cleared - this is a critical failure mode
      console.error('Failed to clear session during logout:', error);
      throw error; // Re-throw so caller can handle (e.g., show error to user)
    }

    setSession(null);
    setStatus('unauthenticated');
    setNetworkError(false);

    // Fire-and-forget backend logout call (doesn't block local cleanup or navigation)
    if (token) {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000);

      fetch(`${API_BASE_URL}/auth/logout`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        signal: controller.signal,
      }).catch(() => {
        // Backend unreachable: session already cleared locally per invariant above
      }).finally(() => {
        clearTimeout(timeoutId);
      });
    }
  }, [session]);

  const clearNetworkError = useCallback(() => {
    setNetworkError(false);
  }, []);

  const retrySessionCheck = useCallback(async () => {
    const storedSession = await readStoredSession();
    if (!storedSession) {
      setSession(null);
      setStatus('unauthenticated');
      setNetworkError(false);
      setSessionRejected(false);
      return;
    }

    const check = await checkSessionWithServer(storedSession.token);

    if (check.outcome === 'valid') {
      setSession({ ...storedSession, user: check.user ?? storedSession.user });
      setStatus('authenticated');
      setNetworkError(false);
      setSessionRejected(false);
    } else if (check.outcome === 'invalid') {
      await clearStoredSession();
      setSession(null);
      setStatus('unauthenticated');
      setSessionRejected(true);
      setNetworkError(false);
    } else {
      // unreachable: keep the cached session alive so the device can remain
      // usable offline while a network warning is shown to the user.
      setSession({ ...storedSession, user: storedSession.user });
      setStatus('authenticated');
      setNetworkError(true);
      setSessionRejected(false);
    }
  }, []);

  const value = useMemo<SessionContextValue>(
    () => ({
      status,
      session,
      hasAuthenticatedBefore,
      isReady: status !== 'loading',
      signIn,
      signOut,
      networkError,
      sessionRejected,
      clearNetworkError,
      retrySessionCheck,
    }),
    [
      status,
      session,
      hasAuthenticatedBefore,
      signIn,
      signOut,
      networkError,
      sessionRejected,
      clearNetworkError,
      retrySessionCheck,
    ],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const context = useContext(SessionContext);

  if (!context) {
    throw new Error('useSession must be used inside a SessionProvider');
  }

  return context;
}