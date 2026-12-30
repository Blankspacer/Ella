'use client';

import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();
googleAuthProvider.setCustomParameters({ prompt: 'select_account' });

export const signInWithGoogle = () => signInWithPopup(auth, googleAuthProvider);
export const firebaseLogOut = () => signOut(auth);

// In-memory session token holder (never written to localStorage or sessionStorage)
let activeSessionToken: string | null = null;

export function setInMemorySessionToken(token: string | null) {
  activeSessionToken = token;
}

export function getInMemorySessionToken(): string | null {
  return activeSessionToken;
}

export async function getFreshIdToken(forceRefresh = false): Promise<string | null> {
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) return null;
  return user.getIdToken(forceRefresh);
}

export async function exchangeSsoSession(user: User): Promise<
  | { ok: true; sessionToken: string }
  | { ok: false; status: number; error: string; shouldSignOut: boolean }
> {
  const attempt = async (forceRefresh: boolean) => {
    const idToken = await user.getIdToken(forceRefresh);
    const res = await fetch('/api/auth/session', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {
        Authorization: `Bearer ${idToken}`,
        'Content-Type': 'application/json',
      },
      cache: 'no-store',
    });
    const raw = await res.text();
    let data: { sessionToken?: string; error?: string } = {};
    if (raw) {
      try {
        data = JSON.parse(raw) as { sessionToken?: string; error?: string };
      } catch {
        data = {};
      }
    }
    return { res, data };
  };

  try {
    let { res, data } = await attempt(false);

    // Retry once with refreshed ID token if the cached token was rejected as 401
    if (res.status === 401) {
      ({ res, data } = await attempt(true));
    }

    // Retry once briefly on transient server/proxy warmup errors or non-JSON 500 responses
    if (
      res.status === 502 ||
      res.status === 503 ||
      res.status === 504 ||
      (res.status === 500 && !data.error)
    ) {
      await new Promise((resolve) => setTimeout(resolve, 700));
      ({ res, data } = await attempt(false));
    }

    if (!res.ok || !data.sessionToken) {
      const statusNote = res.status >= 500 ? ` (HTTP ${res.status})` : '';
      return {
        ok: false,
        status: res.status,
        error:
          data.error ??
          `Unable to verify your SSO session${statusNote}. Please try again.`,
        shouldSignOut: res.status === 403,
      };
    }

    setInMemorySessionToken(data.sessionToken);
    return { ok: true, sessionToken: data.sessionToken };
  } catch (err: unknown) {
    console.error('SSO session exchange error:', err);
    const code =
      typeof err === 'object' && err !== null && 'code' in err
        ? String((err as { code?: unknown }).code)
        : '';
    return {
      ok: false,
      status: 0,
      error: code
        ? `Unable to complete SSO verification (${code}). Please try again.`
        : 'Unable to reach the authentication server. Please refresh and try again.',
      shouldSignOut: false,
    };
  }
}

export async function authFetch(
  input: string,
  init: RequestInit = {}
): Promise<Response> {
  const token = await getFreshIdToken();
  if (!token) {
    throw new Error('Authentication required. Please sign in.');
  }
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (activeSessionToken) {
    headers.set('X-Ella-Session', activeSessionToken);
  }
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(input, { ...init, headers, credentials: 'same-origin' });
}
