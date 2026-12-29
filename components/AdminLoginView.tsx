'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { motion } from 'motion/react';
import {
  AlertCircle,
  ArrowLeft,
  Clock,
  Lock,
  ShieldCheck,
  KeyRound,
  LogOut,
  Loader2,
} from 'lucide-react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  auth,
  firebaseLogOut,
  setInMemorySessionToken,
  signInWithGoogle,
} from '@/src/lib/firebase';
import { EllaAvatar } from './EllaAvatar';

const REASON_MESSAGES: Record<string, { tone: 'amber' | 'neutral' | 'red'; text: string }> = {
  expired: {
    tone: 'amber',
    text: 'Your Control Center session expired. Please sign in again with Google SSO.',
  },
  idle: {
    tone: 'amber',
    text: 'You were signed out after reaching the inactivity timeout.',
  },
  revoked: {
    tone: 'amber',
    text: 'Your previous session was revoked. Please sign in to start a new session.',
  },
  logout: {
    tone: 'neutral',
    text: 'You have been securely signed out and your session was revoked.',
  },
  denied: {
    tone: 'red',
    text: 'This account is not authorized to access the Super Admin Control Center.',
  },
};

export function AdminLoginView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const reason = searchParams.get('reason') ?? '';
  const reasonBanner = REASON_MESSAGES[reason] ?? null;

  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  async function exchangeTokenAndEnter(user: User) {
    setSubmitting(true);
    setError(null);
    try {
      const idToken = await user.getIdToken(true);
      const res = await fetch('/api/auth/session', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${idToken}`,
          'Content-Type': 'application/json',
        },
      });
      const data = await res.json();
      if (!res.ok) {
        setInMemorySessionToken(null);
        await firebaseLogOut();
        setError(
          data.error ??
            'Access denied. Only authorized Super Admin accounts may enter.'
        );
        return;
      }
      setInMemorySessionToken(data.sessionToken);
      router.replace('/admin');
    } catch {
      setError('Unable to complete SSO verification. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGoogleSignIn() {
    setSubmitting(true);
    setError(null);
    try {
      const cred = await signInWithGoogle();
      await exchangeTokenAndEnter(cred.user);
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setError('Sign-in was canceled before completing verification.');
      } else if (code === 'auth/popup-blocked') {
        setError('Your browser blocked the Google SSO pop-up. Please allow pop-ups for this site and try again.');
      } else if (code === 'auth/unauthorized-domain') {
        setError('This preview domain is not yet authorized for Firebase SSO.');
      } else {
        setError(
          code
            ? `Google SSO sign-in failed (${code}). Please try again.`
            : 'Google SSO sign-in failed. Please allow pop-ups and try again.'
        );
      }
      setSubmitting(false);
    }
  }

  async function handleSwitchAccount() {
    setError(null);
    setInMemorySessionToken(null);
    await firebaseLogOut();
  }

  return (
    <div className="min-h-screen bg-[#F7F9FC] text-[#0B1736]">
      <div className="grid min-h-screen grid-cols-1 lg:grid-cols-12">
        {/* Left Identity Column */}
        <div className="flex flex-col justify-between bg-[#0B1736] px-8 py-10 text-white lg:col-span-5 lg:px-12 lg:py-12">
          <div>
            <Link
              href="/"
              className="inline-flex items-center gap-2 text-sm text-white/75 transition-colors hover:text-white"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to ELLA Portal
            </Link>
            <div className="mt-12 flex items-center gap-4">
              <EllaAvatar size="lg" className="border-white/20 bg-white/10" />
              <div>
                <p className="font-display text-2xl font-bold tracking-tight">ELLA</p>
                <p className="text-sm text-white/75">Super Admin Control Center</p>
              </div>
            </div>
            <h1 className="mt-8 text-2xl font-semibold leading-snug tracking-tight text-white lg:text-3xl [text-wrap:balance]">
              Protected access for workspace owners and administrators.
            </h1>
            <p className="mt-4 text-sm leading-relaxed text-white/70">
              Sign in using your verified Google Workspace or OIDC account to manage the 8-day
              onboarding roadmap, authorize administrators, monitor audit activity, and configure
              ELLA.
            </p>
          </div>

          <div className="mt-10 space-y-4 border-t border-white/15 pt-8 text-sm">
            <div className="flex items-start gap-3">
              <KeyRound className="mt-0.5 h-4 w-4 shrink-0 text-[#38BDF8]" />
              <div>
                <p className="font-medium text-white">SSO / OIDC Token Verification</p>
                <p className="text-xs text-white/65">
                  Every API call verifies a signed identity token server-side.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#38BDF8]" />
              <div>
                <p className="font-medium text-white">Public Registration Disabled</p>
                <p className="text-xs text-white/65">
                  Unauthorized accounts cannot self-register as Super Admin.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#38BDF8]" />
              <div>
                <p className="font-medium text-white">Session Expiration & Revocation</p>
                <p className="text-xs text-white/65">
                  Sessions enforce idle and absolute timeouts persisted in PostgreSQL.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Right Sign-in Column */}
        <div className="flex items-center justify-center px-6 py-12 lg:col-span-7 lg:px-12">
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-md rounded-2xl border border-[#E2E8F0] bg-white p-8 sm:p-10"
          >
            <div className="mb-6">
              <p className="text-xs font-medium text-[#1A4ED8]">Phase 02 · Restricted Access</p>
              <h2 className="mt-1.5 text-2xl font-bold tracking-tight text-[#0B1736]">
                Sign in to Control Center
              </h2>
              <p className="mt-2 text-sm text-[#475569]">
                Continue with your authorized Google SSO account to start a verified session.
              </p>
            </div>

            {reasonBanner && !error && (
              <div
                className={`mb-5 flex items-start gap-2.5 rounded-lg border px-3.5 py-3 text-xs leading-relaxed ${
                  reasonBanner.tone === 'amber'
                    ? 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E]'
                    : reasonBanner.tone === 'red'
                    ? 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]'
                    : 'border-[#E2E8F0] bg-[#F8FAFC] text-[#334155]'
                }`}
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{reasonBanner.text}</span>
              </div>
            )}

            {error && (
              <div className="mb-5 flex items-start gap-2.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-3 text-xs leading-relaxed text-[#991B1B]">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {!authReady ? (
              <div className="flex items-center justify-center py-8 text-sm text-[#64748B]">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Checking authentication state...
              </div>
            ) : currentUser ? (
              <div className="space-y-4">
                <div className="rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] p-4">
                  <p className="text-xs text-[#64748B]">Signed in with Google as</p>
                  <p className="mt-1 text-sm font-semibold text-[#0B1736]">
                    {currentUser.displayName ?? currentUser.email}
                  </p>
                  <p className="text-xs text-[#475569]">{currentUser.email}</p>
                </div>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void exchangeTokenAndEnter(currentUser)}
                  className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#1A4ED8] px-4 text-sm font-medium text-white transition-colors hover:bg-[#153EB0] disabled:opacity-60 cursor-pointer"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Verifying session...
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="h-4 w-4" />
                      Enter Control Center
                    </>
                  )}
                </button>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleSwitchAccount()}
                  className="flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-4 text-sm font-medium text-[#475569] transition-colors hover:bg-[#F7F9FC] hover:text-[#0B1736] cursor-pointer"
                >
                  <LogOut className="h-4 w-4" />
                  Use a different Google account
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleGoogleSignIn()}
                className="flex h-11 w-full items-center justify-center gap-2.5 rounded-lg bg-[#0B1736] px-4 text-sm font-medium text-white transition-colors hover:bg-[#1E293B] disabled:opacity-60 cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Authenticating via SSO...
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-4 w-4" />
                    Continue with Google SSO
                  </>
                )}
              </button>
            )}

            <div className="mt-8 border-t border-[#E2E8F0] pt-5 text-xs leading-relaxed text-[#64748B]">
              <p>
                Need administrator access? Ask an existing Super Admin to pre-authorize your email
                inside <span className="font-medium text-[#334155]">Access & Sessions</span>. Public
                self-registration is permanently turned off.
              </p>
            </div>
          </motion.div>
        </div>
      </div>
    </div>
  );
}
