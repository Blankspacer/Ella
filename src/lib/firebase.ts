'use client';

import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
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

export async function getFreshIdToken(): Promise<string | null> {
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) return null;
  return user.getIdToken();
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
  return fetch(input, { ...init, headers });
}
