'use client';

import { useState, useEffect, useCallback, useMemo, FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { onAuthStateChanged } from 'firebase/auth';
import {
  AlertCircle,
  CheckCircle2,
  Circle,
  Clock,
  Database,
  ExternalLink,
  FileText,
  Layers,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  MessageSquare,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  auth,
  authFetch,
  exchangeSsoSession,
  firebaseLogOut,
  getInMemorySessionToken,
  setInMemorySessionToken,
} from '@/src/lib/firebase';
import { EllaAvatar } from './EllaAvatar';
import { AdminAssistantPanel } from './AdminAssistantPanel';
import type {
  ActiveSessionInfo,
  AdminSessionRecord,
  AdminUser,
  AllowlistEntry,
  AuditLogEntry,
  DatabaseTableSummary,
  FullCompanySettings,
  SprintPhase,
} from '@/src/lib/types';

type TabKey =
  | 'overview'
  | 'assistant'
  | 'roadmap'
  | 'access'
  | 'settings'
  | 'audit'
  | 'database';

interface DashboardPayload {
  session: ActiveSessionInfo;
  metrics: {
    totalPhases: number;
    completedPhases: number;
    inProgressPhases: number;
    authorizedAdmins: number;
    registeredAdmins: number;
    activeSessions: number;
    auditEvents: number;
  };
  settings: FullCompanySettings;
  phases: SprintPhase[];
  auditLogs: AuditLogEntry[];
  access: {
    users: AdminUser[];
    allowlist: AllowlistEntry[];
    sessions: AdminSessionRecord[];
  };
  schema: DatabaseTableSummary[];
}

const NAV_ITEMS: Array<{ key: TabKey; label: string; icon: typeof LayoutDashboard }> = [
  { key: 'overview', label: 'Overview', icon: LayoutDashboard },
  { key: 'assistant', label: 'ELLA Assistant', icon: MessageSquare },
  { key: 'roadmap', label: 'Sprint Roadmap', icon: Layers },
  { key: 'access', label: 'Access & Sessions', icon: Users },
  { key: 'settings', label: 'Workspace Policies', icon: Settings },
  { key: 'audit', label: 'Audit Log', icon: FileText },
  { key: 'database', label: 'Database Schema', icon: Database },
];

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatRemaining(expiresAtIso: string, nowMs: number): string {
  const diff = new Date(expiresAtIso).getTime() - nowMs;
  if (diff <= 0) return 'Expired';
  const mins = Math.floor(diff / 60_000);
  const hours = Math.floor(mins / 60);
  const remMins = mins % 60;
  if (hours > 0) return `${hours}h ${remMins}m left`;
  return `${Math.max(1, remMins)}m left`;
}

function formatRole(role: string): string {
  return role
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function AdminControlCenter() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<TabKey>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [booting, setBooting] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [banner, setBanner] = useState<{ tone: 'error' | 'success'; text: string } | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Roadmap editing state
  const [phaseFilter, setPhaseFilter] = useState<'all' | 'completed' | 'in_progress' | 'planned'>('all');
  const [editingPhase, setEditingPhase] = useState<SprintPhase | null>(null);
  const [phaseStatusDraft, setPhaseStatusDraft] = useState<SprintPhase['status']>('planned');
  const [phaseNotesDraft, setPhaseNotesDraft] = useState('');
  const [savingPhase, setSavingPhase] = useState(false);

  // Access & Sessions state
  const [accessSubTab, setAccessSubTab] = useState<'allowlist' | 'users' | 'sessions'>('allowlist');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'super_admin' | 'hr_admin' | 'it_admin'>('hr_admin');
  const [inviteNotes, setInviteNotes] = useState('');
  const [inviting, setInviting] = useState(false);

  // Settings draft state
  const [settingsDraft, setSettingsDraft] = useState({
    companyName: '',
    assistantName: '',
    welcomeGreeting: '',
    allowedDomain: '',
    sessionTtlMinutes: 480,
    idleTimeoutMinutes: 30,
  });
  const [savingSettings, setSavingSettings] = useState(false);

  // Audit filter state
  const [auditSearch, setAuditSearch] = useState('');
  const [auditCategory, setAuditCategory] = useState<string>('all');

  // Database schema expanded table
  const [expandedTable, setExpandedTable] = useState<string>('users');

  const handleSessionExpiry = useCallback(
    async (code?: string) => {
      setInMemorySessionToken(null);
      await firebaseLogOut().catch(() => undefined);
      const reason =
        code === 'SESSION_IDLE_TIMEOUT'
          ? 'idle'
          : code === 'SESSION_REVOKED'
          ? 'revoked'
          : code === 'ACCESS_DENIED'
          ? 'denied'
          : 'expired';
      router.replace(`/admin/login?reason=${reason}`);
    },
    [router]
  );

  const loadDashboard = useCallback(
    async (showSpinner = false) => {
      if (showSpinner) setRefreshing(true);
      try {
        const res = await authFetch('/api/admin/dashboard');
        const raw = await res.text();
        let payload: DashboardPayload & { error?: string; code?: string } =
          {} as DashboardPayload & { error?: string; code?: string };
        if (raw) {
          try {
            payload = JSON.parse(raw) as DashboardPayload & { error?: string; code?: string };
          } catch {
            payload = {} as DashboardPayload & { error?: string; code?: string };
          }
        }
        if (!res.ok) {
          if (res.status === 401 || res.status === 403) {
            await handleSessionExpiry(payload.code);
            return;
          }
          setBanner({
            tone: 'error',
            text:
              payload.error ??
              `Unable to load Control Center data (HTTP ${res.status}).`,
          });
          return;
        }
        setData(payload);
        if (payload.settings) {
          setSettingsDraft({
            companyName: payload.settings.companyName,
            assistantName: payload.settings.assistantName,
            welcomeGreeting: payload.settings.welcomeGreeting,
            allowedDomain: payload.settings.allowedDomain ?? '',
            sessionTtlMinutes: payload.settings.sessionTtlMinutes,
            idleTimeoutMinutes: payload.settings.idleTimeoutMinutes,
          });
        }
      } catch {
        setBanner({
          tone: 'error',
          text: 'Connection interrupted while refreshing dashboard data.',
        });
      } finally {
        setRefreshing(false);
        setBooting(false);
      }
    },
    [handleSessionExpiry]
  );

  useEffect(() => {
    let active = true;
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (!active) return;
      if (!user) {
        setInMemorySessionToken(null);
        router.replace('/admin/login');
        return;
      }

      if (!getInMemorySessionToken()) {
        const result = await exchangeSsoSession(user);
        if (!result.ok) {
          if (result.shouldSignOut) {
            await handleSessionExpiry('ACCESS_DENIED');
          } else {
            setBanner({ tone: 'error', text: result.error });
            setBooting(false);
          }
          return;
        }
      }

      await loadDashboard(false);
    });

    return () => {
      active = false;
      unsub();
    };
  }, [handleSessionExpiry, loadDashboard, router]);

  useEffect(() => {
    const id = setInterval(() => {
      setNowMs(Date.now());
    }, 30_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (!data?.session.session.expiresAt) return;
    if (nowMs >= new Date(data.session.session.expiresAt).getTime()) {
      void handleSessionExpiry('SESSION_EXPIRED');
    }
  }, [data?.session.session.expiresAt, handleSessionExpiry, nowMs]);

  async function handleLogout() {
    try {
      await authFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Proceed to clear client state even if network dropped
    }
    setInMemorySessionToken(null);
    await firebaseLogOut().catch(() => undefined);
    router.replace('/admin/login?reason=logout');
  }

  function openPhaseEditor(phase: SprintPhase) {
    setEditingPhase(phase);
    setPhaseStatusDraft(phase.status);
    setPhaseNotesDraft(phase.notes ?? '');
  }

  async function handleSavePhase(e: FormEvent) {
    e.preventDefault();
    if (!editingPhase || savingPhase) return;
    setSavingPhase(true);
    setBanner(null);
    try {
      const res = await authFetch(`/api/admin/phases/${editingPhase.phaseNumber}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: phaseStatusDraft,
          notes: phaseNotesDraft,
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        if (res.status === 401) {
          await handleSessionExpiry(payload.code);
          return;
        }
        setBanner({ tone: 'error', text: payload.error ?? 'Failed to update phase.' });
        return;
      }
      setEditingPhase(null);
      setBanner({
        tone: 'success',
        text: `Phase ${String(editingPhase.phaseNumber).padStart(2, '0')} updated.`,
      });
      await loadDashboard(false);
    } catch {
      setBanner({ tone: 'error', text: 'Failed to update phase.' });
    } finally {
      setSavingPhase(false);
    }
  }

  async function handleInviteAdmin(e: FormEvent) {
    e.preventDefault();
    if (!inviteEmail.trim() || inviting) return;
    setInviting(true);
    setBanner(null);
    try {
      const res = await authFetch('/api/admin/access', {
        method: 'POST',
        body: JSON.stringify({
          email: inviteEmail.trim(),
          role: inviteRole,
          notes: inviteNotes.trim(),
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        if (res.status === 401) {
          await handleSessionExpiry(payload.code);
          return;
        }
        setBanner({ tone: 'error', text: payload.error ?? 'Failed to authorize email.' });
        return;
      }
      setInviteEmail('');
      setInviteNotes('');
      setBanner({
        tone: 'success',
        text: `${payload.entry.email} is now authorized as ${formatRole(payload.entry.role)}.`,
      });
      await loadDashboard(false);
    } catch {
      setBanner({ tone: 'error', text: 'Failed to authorize email.' });
    } finally {
      setInviting(false);
    }
  }

  async function handleRemoveAllowlist(id: number, email: string) {
    setBanner(null);
    try {
      const res = await authFetch(`/api/admin/access/${id}`, { method: 'DELETE' });
      const payload = await res.json();
      if (!res.ok) {
        setBanner({ tone: 'error', text: payload.error ?? 'Unable to revoke entry.' });
        return;
      }
      setBanner({ tone: 'success', text: `Revoked pre-authorization for ${email}.` });
      await loadDashboard(false);
    } catch {
      setBanner({ tone: 'error', text: 'Unable to revoke entry.' });
    }
  }

  async function handleToggleUser(userId: number, nextActive: boolean) {
    setBanner(null);
    try {
      const res = await authFetch(`/api/admin/users/${userId}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: nextActive }),
      });
      const payload = await res.json();
      if (!res.ok) {
        setBanner({ tone: 'error', text: payload.error ?? 'Unable to update user.' });
        return;
      }
      setBanner({
        tone: 'success',
        text: `Updated account status for ${payload.user.email}.`,
      });
      await loadDashboard(false);
    } catch {
      setBanner({ tone: 'error', text: 'Unable to update user.' });
    }
  }

  async function handleRevokeSession(sessionKey: string) {
    setBanner(null);
    try {
      const res = await authFetch(`/api/admin/sessions/${sessionKey}`, {
        method: 'DELETE',
      });
      const payload = await res.json();
      if (!res.ok) {
        setBanner({ tone: 'error', text: payload.error ?? 'Unable to revoke session.' });
        return;
      }
      if (sessionKey === data?.session.session.sessionKey) {
        await handleSessionExpiry('SESSION_REVOKED');
        return;
      }
      setBanner({ tone: 'success', text: `Revoked session ${sessionKey}.` });
      await loadDashboard(false);
    } catch {
      setBanner({ tone: 'error', text: 'Unable to revoke session.' });
    }
  }

  async function handleSaveSettings(e: FormEvent) {
    e.preventDefault();
    if (savingSettings) return;
    setSavingSettings(true);
    setBanner(null);
    try {
      const res = await authFetch('/api/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          ...settingsDraft,
          sessionTtlMinutes: Number(settingsDraft.sessionTtlMinutes),
          idleTimeoutMinutes: Number(settingsDraft.idleTimeoutMinutes),
        }),
      });
      const payload = await res.json();
      if (!res.ok) {
        if (res.status === 401) {
          await handleSessionExpiry(payload.code);
          return;
        }
        setBanner({ tone: 'error', text: payload.error ?? 'Unable to save settings.' });
        return;
      }
      setBanner({
        tone: 'success',
        text: 'Workspace and session security policies saved to PostgreSQL.',
      });
      await loadDashboard(false);
    } catch {
      setBanner({ tone: 'error', text: 'Unable to save settings.' });
    } finally {
      setSavingSettings(false);
    }
  }

  const filteredPhases = useMemo(() => {
    const all = data?.phases ?? [];
    if (phaseFilter === 'all') return all;
    return all.filter((p) => p.status === phaseFilter);
  }, [data?.phases, phaseFilter]);

  const filteredAudit = useMemo(() => {
    const logs = data?.auditLogs ?? [];
    const q = auditSearch.trim().toLowerCase();
    return logs.filter((entry) => {
      if (auditCategory !== 'all' && entry.category !== auditCategory) return false;
      if (!q) return true;
      return (
        entry.actorEmail.toLowerCase().includes(q) ||
        entry.action.toLowerCase().includes(q) ||
        entry.detail.toLowerCase().includes(q)
      );
    });
  }, [data?.auditLogs, auditSearch, auditCategory]);

  const isSuperAdmin = data?.session.user.role === 'super_admin';
  const activeNavLabel = NAV_ITEMS.find((n) => n.key === activeTab)?.label ?? 'Overview';

  if (booting) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F7F9FC] text-[#475569]">
        <div className="flex items-center gap-3 text-sm">
          <Loader2 className="h-4 w-4 animate-spin text-[#1A4ED8]" />
          Verifying Super Admin session...
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#F7F9FC] px-6 text-center">
        <AlertCircle className="h-8 w-8 text-[#DC2626]" />
        <h1 className="mt-4 text-lg font-semibold text-[#0B1736]">
          Control Center unavailable
        </h1>
        <p className="mt-2 max-w-md text-sm text-[#475569]">
          {banner?.text ?? 'We could not load your session right now.'}
        </p>
        <div className="mt-6 flex items-center gap-3">
          <button
            type="button"
            onClick={() => void loadDashboard(true)}
            className="rounded-lg bg-[#0B1736] px-4 py-2 text-sm font-medium text-white cursor-pointer"
          >
            Retry
          </button>
          <Link
            href="/admin/login"
            className="rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-sm font-medium text-[#0B1736]"
          >
            Return to login
          </Link>
        </div>
      </div>
    );
  }

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white border-r border-[#E2E8F0]">
      <div className="flex h-16 items-center justify-between border-b border-[#E2E8F0] px-5">
        <Link href="/" className="flex items-center gap-2.5 whitespace-nowrap shrink-0">
          <EllaAvatar size="sm" />
          <div>
            <p className="font-display text-base font-bold leading-none text-[#0B1736]">ELLA</p>
            <p className="mt-0.5 text-[11px] text-[#64748B]">Control Center</p>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          className="rounded-md p-1.5 text-[#64748B] hover:bg-[#F1F5F9] lg:hidden cursor-pointer"
          aria-label="Close navigation"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                setActiveTab(item.key);
                setMobileNavOpen(false);
                setBanner(null);
              }}
              className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-[#EFF5FF] text-[#1A4ED8]'
                  : 'text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0B1736]'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              {item.label}
            </button>
          );
        })}
      </nav>

      <div className="border-t border-[#E2E8F0] p-4">
        <div className="mb-3 flex items-center gap-3">
          <EllaAvatar size="md" className="h-10 w-10" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-[#0B1736]">
              {data.session.user.fullName}
            </p>
            <p className="truncate text-xs text-[#64748B]">{data.session.user.email}</p>
          </div>
        </div>
        <p className="mb-3 text-[11px] text-[#475569] tabular-nums">
          {formatRole(data.session.user.role)} ·{' '}
          {formatRemaining(data.session.session.expiresAt, nowMs)}
        </p>
        <button
          type="button"
          onClick={() => void handleLogout()}
          className="flex h-9 w-full items-center justify-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-3 text-xs font-medium text-[#334155] transition-colors hover:bg-[#FEF2F2] hover:border-[#FECACA] hover:text-[#DC2626] cursor-pointer"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F7F9FC] text-[#0B1736]">
      {/* Desktop Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 lg:block">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#0B1736]/40"
            onClick={() => setMobileNavOpen(false)}
          />
          <div className="relative z-10 w-64 max-w-[80vw]">{sidebarContent}</div>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-[#E2E8F0] bg-white px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="rounded-lg border border-[#E2E8F0] p-2 text-[#475569] lg:hidden cursor-pointer"
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0 truncate">
              <span className="text-[#64748B] whitespace-nowrap">Control Center</span>
              <span className="text-[#94A3B8]">/</span>
              <span className="font-semibold text-[#0B1736] truncate">{activeNavLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => void loadDashboard(true)}
              disabled={refreshing}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 text-xs font-medium text-[#334155] transition-colors hover:bg-[#F8FAFC] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <Link
              href="/"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0B1736] px-3 text-xs font-medium text-white transition-colors hover:bg-[#1E293B] whitespace-nowrap shrink-0"
            >
              Public Portal
              <ExternalLink className="h-3.5 w-3.5" />
            </Link>
          </div>
        </header>

        <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {banner && (
            <div
              className={`mb-6 flex items-center justify-between gap-3 rounded-lg border px-4 py-3 text-sm ${
                banner.tone === 'error'
                  ? 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]'
                  : 'border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]'
              }`}
            >
              <div className="flex items-center gap-2">
                {banner.tone === 'error' ? (
                  <AlertCircle className="h-4 w-4 shrink-0" />
                ) : (
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                )}
                <span>{banner.text}</span>
              </div>
              <button
                type="button"
                onClick={() => setBanner(null)}
                className="text-current opacity-70 hover:opacity-100 cursor-pointer"
                aria-label="Dismiss notice"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* OVERVIEW TAB */}
          {activeTab === 'overview' && (
            <div className="space-y-8">
              <div className="flex items-center gap-4">
                <EllaAvatar size="lg" className="h-16 w-16" />
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-[#0B1736]">
                    Welcome back, {data.session.user.fullName.split(' ')[0]}
                  </h1>
                  <p className="mt-1 text-sm text-[#475569]">
                    {data.settings.companyName} · {data.settings.ssoProvider} · Registration locked
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
                <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
                  <p className="text-xs text-[#64748B]">Completed Phases</p>
                  <p className="mt-2 font-mono text-2xl font-semibold text-[#0B1736] tabular-nums">
                    {data.metrics.completedPhases}/{data.metrics.totalPhases}
                  </p>
                  <p className="mt-1 text-xs text-[#475569] tabular-nums">
                    {data.metrics.inProgressPhases} in progress
                  </p>
                </div>
                <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
                  <p className="text-xs text-[#64748B]">Authorized Admins</p>
                  <p className="mt-2 font-mono text-2xl font-semibold text-[#0B1736] tabular-nums">
                    {data.metrics.authorizedAdmins}
                  </p>
                  <p className="mt-1 text-xs text-[#475569] tabular-nums">
                    {data.metrics.registeredAdmins} active SSO profile(s)
                  </p>
                </div>
                <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
                  <p className="text-xs text-[#64748B]">Active Sessions</p>
                  <p className="mt-2 font-mono text-2xl font-semibold text-[#1A4ED8] tabular-nums">
                    {data.metrics.activeSessions}
                  </p>
                  <p className="mt-1 text-xs text-[#475569] tabular-nums">
                    TTL {data.settings.sessionTtlMinutes}m · Idle {data.settings.idleTimeoutMinutes}m
                  </p>
                </div>
                <div className="rounded-xl border border-[#E2E8F0] bg-white p-5">
                  <p className="text-xs text-[#64748B]">Audit Events</p>
                  <p className="mt-2 font-mono text-2xl font-semibold text-[#0B1736] tabular-nums">
                    {data.metrics.auditEvents}
                  </p>
                  <p className="mt-1 text-xs text-[#475569]">PostgreSQL recorded</p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <section className="rounded-xl border border-[#E2E8F0] bg-white lg:col-span-7">
                  <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
                    <h2 className="text-sm font-semibold text-[#0B1736]">
                      Day 01 & Upcoming Milestones
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('roadmap')}
                      className="text-xs font-medium text-[#1A4ED8] hover:underline cursor-pointer"
                    >
                      Manage all 15
                    </button>
                  </div>
                  <div className="divide-y divide-[#E2E8F0]">
                    {data.phases.slice(0, 6).map((phase) => (
                      <div
                        key={phase.phaseNumber}
                        className="flex items-center justify-between gap-4 px-5 py-3 text-sm"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-medium text-[#0B1736]">
                            <span className="mr-2 font-mono text-xs text-[#64748B] tabular-nums">
                              {String(phase.phaseNumber).padStart(2, '0')}
                            </span>
                            {phase.title}
                          </p>
                          <p className="truncate text-xs text-[#64748B]">
                            Day {String(phase.dayNumber).padStart(2, '0')} · {phase.dayTitle}
                          </p>
                        </div>
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                            phase.status === 'completed'
                              ? 'text-[#059669]'
                              : phase.status === 'in_progress'
                              ? 'text-[#D97706]'
                              : 'text-[#64748B]'
                          }`}
                        >
                          {phase.status === 'completed' ? (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          ) : phase.status === 'in_progress' ? (
                            <Clock className="h-3.5 w-3.5" />
                          ) : (
                            <Circle className="h-3 w-3" />
                          )}
                          {phase.status === 'completed'
                            ? 'Completed'
                            : phase.status === 'in_progress'
                            ? 'In Progress'
                            : 'Planned'}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>

                <section className="rounded-xl border border-[#E2E8F0] bg-white lg:col-span-5">
                  <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-4">
                    <h2 className="text-sm font-semibold text-[#0B1736]">Recent Security Events</h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('audit')}
                      className="text-xs font-medium text-[#1A4ED8] hover:underline cursor-pointer"
                    >
                      View log
                    </button>
                  </div>
                  <div className="divide-y divide-[#E2E8F0]">
                    {data.auditLogs.slice(0, 6).map((entry) => (
                      <div key={entry.id} className="px-5 py-3">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-semibold text-[#0B1736]">{entry.action}</p>
                          <span className="font-mono text-[11px] text-[#64748B] tabular-nums whitespace-nowrap">
                            {formatDateTime(entry.createdAt)}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-[#475569] line-clamp-1">{entry.detail}</p>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            </div>
          )}

          {/* ELLA ASSISTANT TAB */}
          {activeTab === 'assistant' && (
            <div className="space-y-4">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-[#0B1736]">
                  ELLA Assistant
                </h1>
                <p className="mt-1 text-sm text-[#475569]">
                  Consult ELLA on onboarding plans, policies, and Day 01–08 sprint execution.
                </p>
              </div>
              <AdminAssistantPanel
                assistantName={data.settings.assistantName}
                adminName={data.session.user.fullName}
                onSessionError={handleSessionExpiry}
              />
            </div>
          )}

          {/* SPRINT ROADMAP TAB */}
          {activeTab === 'roadmap' && (
            <div className="space-y-6">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-[#0B1736]">
                    Sprint Roadmap (15 Phases)
                  </h1>
                  <p className="mt-1 text-sm text-[#475569]">
                    Update status and implementation notes directly in PostgreSQL.
                  </p>
                </div>
                <div className="inline-flex items-center gap-1 rounded-lg bg-[#E2E8F0]/60 p-1 self-start">
                  {(
                    [
                      ['all', 'All'],
                      ['completed', 'Completed'],
                      ['in_progress', 'In Progress'],
                      ['planned', 'Planned'],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setPhaseFilter(val)}
                      className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        phaseFilter === val
                          ? 'bg-white text-[#0B1736] shadow-sm'
                          : 'text-[#475569] hover:text-[#0B1736]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-[#E2E8F0] bg-white">
                <table className="w-full min-w-[720px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-medium text-[#64748B]">
                      <th className="px-4 py-3">Phase</th>
                      <th className="px-4 py-3">Day</th>
                      <th className="px-4 py-3">Title & Outcome</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {filteredPhases.map((phase) => (
                      <tr key={phase.phaseNumber} className="hover:bg-[#F8FAFC]">
                        <td className="px-4 py-3 font-mono text-xs text-[#475569] tabular-nums whitespace-nowrap">
                          Phase {String(phase.phaseNumber).padStart(2, '0')}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-[#64748B] tabular-nums whitespace-nowrap">
                          Day {String(phase.dayNumber).padStart(2, '0')}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-[#0B1736]">{phase.title}</p>
                          <p className="mt-0.5 text-xs text-[#64748B] line-clamp-1">
                            {phase.notes ? `Note: ${phase.notes}` : phase.expectedResult}
                          </p>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                              phase.status === 'completed'
                                ? 'text-[#059669]'
                                : phase.status === 'in_progress'
                                ? 'text-[#D97706]'
                                : 'text-[#64748B]'
                            }`}
                          >
                            {phase.status === 'completed' ? (
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            ) : phase.status === 'in_progress' ? (
                              <Clock className="h-3.5 w-3.5" />
                            ) : (
                              <Circle className="h-3 w-3" />
                            )}
                            {phase.status === 'completed'
                              ? 'Completed'
                              : phase.status === 'in_progress'
                              ? 'In Progress'
                              : 'Planned'}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openPhaseEditor(phase)}
                            className="rounded-md border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-[#0B1736] hover:border-[#1A4ED8] hover:text-[#1A4ED8] cursor-pointer"
                          >
                            Update
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {editingPhase && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1736]/40 px-4">
                  <form
                    onSubmit={handleSavePhase}
                    className="w-full max-w-lg rounded-2xl border border-[#E2E8F0] bg-white p-6"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="font-mono text-xs text-[#1A4ED8] tabular-nums">
                          Day {String(editingPhase.dayNumber).padStart(2, '0')} · Phase{' '}
                          {String(editingPhase.phaseNumber).padStart(2, '0')}
                        </p>
                        <h3 className="mt-1 text-lg font-semibold text-[#0B1736]">
                          {editingPhase.title}
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => setEditingPhase(null)}
                        className="rounded-md p-1 text-[#64748B] hover:bg-[#F1F5F9] cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="mt-5 space-y-4">
                      <div>
                        <label className="block text-xs font-medium text-[#334155]">Status</label>
                        <select
                          value={phaseStatusDraft}
                          onChange={(e) =>
                            setPhaseStatusDraft(e.target.value as SprintPhase['status'])
                          }
                          className="mt-1.5 h-10 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 text-sm text-[#0B1736]"
                        >
                          <option value="planned">Planned</option>
                          <option value="in_progress">In Progress</option>
                          <option value="completed">Completed</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-[#334155]">
                          Implementation Notes
                        </label>
                        <textarea
                          rows={4}
                          maxLength={1000}
                          value={phaseNotesDraft}
                          onChange={(e) => setPhaseNotesDraft(e.target.value)}
                          placeholder="Record milestones, decisions, or review items..."
                          className="mt-1.5 w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-sm text-[#0B1736] placeholder:text-[#94A3B8]"
                        />
                      </div>
                    </div>

                    <div className="mt-6 flex items-center justify-end gap-2.5">
                      <button
                        type="button"
                        onClick={() => setEditingPhase(null)}
                        className="h-9 rounded-lg border border-[#E2E8F0] bg-white px-4 text-xs font-medium text-[#334155] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={savingPhase}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1A4ED8] px-4 text-xs font-medium text-white hover:bg-[#153EB0] disabled:opacity-50 cursor-pointer"
                      >
                        {savingPhase && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                        Save Phase
                      </button>
                    </div>
                  </form>
                </div>
              )}
            </div>
          )}

          {/* ACCESS & SESSIONS TAB */}
          {activeTab === 'access' && (
            <div className="space-y-6">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-[#0B1736]">
                    Access & Sessions
                  </h1>
                  <p className="mt-1 text-sm text-[#475569]">
                    Public Super Admin registration is disabled. Manage authorized accounts and
                    active SSO sessions here.
                  </p>
                </div>

                <div className="inline-flex items-center gap-1 rounded-lg bg-[#E2E8F0]/60 p-1 self-start">
                  {(
                    [
                      ['allowlist', 'Allowlist'],
                      ['users', 'Accounts'],
                      ['sessions', 'Sessions'],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setAccessSubTab(val)}
                      className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        accessSubTab === val
                          ? 'bg-white text-[#0B1736] shadow-sm'
                          : 'text-[#475569] hover:text-[#0B1736]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {accessSubTab === 'allowlist' && (
                <div className="space-y-6">
                  {isSuperAdmin && (
                    <form
                      onSubmit={handleInviteAdmin}
                      className="rounded-xl border border-[#E2E8F0] bg-white p-6"
                    >
                      <h2 className="flex items-center gap-2 text-sm font-semibold text-[#0B1736]">
                        <UserPlus className="h-4 w-4 text-[#1A4ED8]" />
                        Pre-authorize Administrator Email
                      </h2>
                      <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-12">
                        <input
                          type="email"
                          required
                          value={inviteEmail}
                          onChange={(e) => setInviteEmail(e.target.value)}
                          placeholder="name@company.com"
                          className="h-10 rounded-lg border border-[#E2E8F0] px-3 text-sm md:col-span-4"
                        />
                        <select
                          value={inviteRole}
                          onChange={(e) =>
                            setInviteRole(
                              e.target.value as 'super_admin' | 'hr_admin' | 'it_admin'
                            )
                          }
                          className="h-10 rounded-lg border border-[#E2E8F0] bg-white px-3 text-sm md:col-span-3"
                        >
                          <option value="hr_admin">HR Admin</option>
                          <option value="it_admin">IT Admin</option>
                          <option value="super_admin">Super Admin</option>
                        </select>
                        <input
                          type="text"
                          value={inviteNotes}
                          onChange={(e) => setInviteNotes(e.target.value)}
                          placeholder="Role note (optional)"
                          maxLength={240}
                          className="h-10 rounded-lg border border-[#E2E8F0] px-3 text-sm md:col-span-3"
                        />
                        <button
                          type="submit"
                          disabled={inviting}
                          className="inline-flex h-10 items-center justify-center rounded-lg bg-[#1A4ED8] px-4 text-sm font-medium text-white hover:bg-[#153EB0] disabled:opacity-50 md:col-span-2 whitespace-nowrap cursor-pointer"
                        >
                          {inviting ? 'Saving...' : 'Authorize'}
                        </button>
                      </div>
                    </form>
                  )}

                  <div className="overflow-x-auto rounded-xl border border-[#E2E8F0] bg-white">
                    <table className="w-full min-w-[640px] border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-medium text-[#64748B]">
                          <th className="px-4 py-3">Email</th>
                          <th className="px-4 py-3">Role</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3">Invited By</th>
                          <th className="px-4 py-3 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2E8F0]">
                        {data.access.allowlist.map((entry) => (
                          <tr key={entry.id} className="hover:bg-[#F8FAFC]">
                            <td className="px-4 py-3">
                              <p className="font-medium text-[#0B1736]">{entry.email}</p>
                              {entry.notes && (
                                <p className="text-xs text-[#64748B]">{entry.notes}</p>
                              )}
                            </td>
                            <td className="px-4 py-3 text-xs text-[#334155]">
                              {formatRole(entry.role)}
                            </td>
                            <td className="px-4 py-3 text-xs font-medium">
                              <span
                                className={
                                  entry.isActive ? 'text-[#059669]' : 'text-[#DC2626]'
                                }
                              >
                                {entry.isActive ? 'Authorized' : 'Revoked'}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-xs text-[#64748B]">
                              {entry.invitedByEmail}
                            </td>
                            <td className="px-4 py-3 text-right">
                              {isSuperAdmin &&
                              entry.isActive &&
                              entry.email !== data.session.user.email ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleRemoveAllowlist(entry.id, entry.email)
                                  }
                                  className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3 py-1 text-xs font-medium text-[#DC2626] hover:bg-[#FEE2E2] cursor-pointer"
                                >
                                  Revoke
                                </button>
                              ) : (
                                <span className="text-xs text-[#94A3B8]">—</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {accessSubTab === 'users' && (
                <div className="overflow-x-auto rounded-xl border border-[#E2E8F0] bg-white">
                  <table className="w-full min-w-[640px] border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-medium text-[#64748B]">
                        <th className="px-4 py-3">Administrator</th>
                        <th className="px-4 py-3">Role</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3">Last Login</th>
                        <th className="px-4 py-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {data.access.users.map((user) => (
                        <tr key={user.id} className="hover:bg-[#F8FAFC]">
                          <td className="px-4 py-3">
                            <p className="font-medium text-[#0B1736]">{user.fullName}</p>
                            <p className="text-xs text-[#64748B]">{user.email}</p>
                          </td>
                          <td className="px-4 py-3 text-xs text-[#334155]">
                            {formatRole(user.role)}
                          </td>
                          <td className="px-4 py-3 text-xs font-medium">
                            <span
                              className={
                                user.isActive ? 'text-[#059669]' : 'text-[#DC2626]'
                              }
                            >
                              {user.isActive ? 'Active' : 'Deactivated'}
                            </span>
                          </td>
                          <td className="px-4 py-3 font-mono text-xs text-[#64748B] tabular-nums">
                            {formatDateTime(user.lastLoginAt)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            {isSuperAdmin && user.id !== data.session.user.id ? (
                              <button
                                type="button"
                                onClick={() => void handleToggleUser(user.id, !user.isActive)}
                                className="rounded-md border border-[#E2E8F0] bg-white px-3 py-1 text-xs font-medium text-[#334155] hover:bg-[#F8FAFC] cursor-pointer"
                              >
                                {user.isActive ? 'Deactivate' : 'Reactivate'}
                              </button>
                            ) : (
                              <span className="text-xs text-[#94A3B8]">
                                {user.id === data.session.user.id ? 'Current user' : '—'}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {accessSubTab === 'sessions' && (
                <div className="overflow-x-auto rounded-xl border border-[#E2E8F0] bg-white">
                  <table className="w-full min-w-[720px] border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-medium text-[#64748B]">
                        <th className="px-4 py-3">Session ID</th>
                        <th className="px-4 py-3">User</th>
                        <th className="px-4 py-3">Expires</th>
                        <th className="px-4 py-3">State</th>
                        <th className="px-4 py-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {data.access.sessions.map((ses) => {
                        const isExpired = new Date(ses.expiresAt).getTime() <= nowMs;
                        const active = !ses.revokedAt && !isExpired;
                        const isCurrent = ses.sessionKey === data.session.session.sessionKey;
                        return (
                          <tr key={ses.sessionKey} className="hover:bg-[#F8FAFC]">
                            <td className="px-4 py-3 font-mono text-xs text-[#334155]">
                              {ses.sessionKey}
                              {isCurrent && (
                                <span className="ml-2 text-[11px] font-sans font-medium text-[#1A4ED8]">
                                  Current
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3">
                              <p className="text-xs font-medium text-[#0B1736]">{ses.userEmail}</p>
                              <p className="max-w-xs truncate text-[11px] text-[#64748B]">
                                {ses.userAgent}
                              </p>
                            </td>
                            <td className="px-4 py-3 font-mono text-xs text-[#64748B] tabular-nums">
                              {formatDateTime(ses.expiresAt)}
                            </td>
                            <td className="px-4 py-3 text-xs font-medium">
                              <span
                                className={
                                  active
                                    ? 'text-[#059669]'
                                    : ses.revokedAt
                                    ? 'text-[#DC2626]'
                                    : 'text-[#D97706]'
                                }
                              >
                                {active ? 'Active' : ses.revokedAt ? 'Revoked' : 'Expired'}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right">
                              {active &&
                              (isSuperAdmin || ses.userId === data.session.user.id) ? (
                                <button
                                  type="button"
                                  onClick={() => void handleRevokeSession(ses.sessionKey)}
                                  className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3 py-1 text-xs font-medium text-[#DC2626] hover:bg-[#FEE2E2] cursor-pointer"
                                >
                                  Revoke
                                </button>
                              ) : (
                                <span className="text-xs text-[#94A3B8]">—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* WORKSPACE POLICIES TAB */}
          {activeTab === 'settings' && (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-[#0B1736]">
                  Workspace Policies
                </h1>
                <p className="mt-1 text-sm text-[#475569]">
                  Configure ELLA branding, greeting copy, and session expiration guardrails.
                </p>
              </div>

              <form
                onSubmit={handleSaveSettings}
                className="rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-6"
              >
                <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                  <div>
                    <label className="block text-xs font-medium text-[#334155]">
                      Company Name
                    </label>
                    <input
                      type="text"
                      required
                      disabled={!isSuperAdmin}
                      value={settingsDraft.companyName}
                      onChange={(e) =>
                        setSettingsDraft((s) => ({ ...s, companyName: e.target.value }))
                      }
                      className="mt-1.5 h-10 w-full rounded-lg border border-[#E2E8F0] px-3 text-sm disabled:bg-[#F8FAFC]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#334155]">
                      Assistant Name
                    </label>
                    <input
                      type="text"
                      required
                      disabled={!isSuperAdmin}
                      value={settingsDraft.assistantName}
                      onChange={(e) =>
                        setSettingsDraft((s) => ({ ...s, assistantName: e.target.value }))
                      }
                      className="mt-1.5 h-10 w-full rounded-lg border border-[#E2E8F0] px-3 text-sm disabled:bg-[#F8FAFC]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#334155]">
                    Welcome Greeting
                  </label>
                  <textarea
                    rows={3}
                    required
                    disabled={!isSuperAdmin}
                    value={settingsDraft.welcomeGreeting}
                    onChange={(e) =>
                      setSettingsDraft((s) => ({ ...s, welcomeGreeting: e.target.value }))
                    }
                    className="mt-1.5 w-full rounded-lg border border-[#E2E8F0] px-3 py-2 text-sm disabled:bg-[#F8FAFC]"
                  />
                </div>

                <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
                  <div>
                    <label className="block text-xs font-medium text-[#334155]">
                      Allowed Domain Note
                    </label>
                    <input
                      type="text"
                      disabled={!isSuperAdmin}
                      placeholder="company.com"
                      value={settingsDraft.allowedDomain}
                      onChange={(e) =>
                        setSettingsDraft((s) => ({ ...s, allowedDomain: e.target.value }))
                      }
                      className="mt-1.5 h-10 w-full rounded-lg border border-[#E2E8F0] px-3 text-sm disabled:bg-[#F8FAFC]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#334155]">
                      Session Lifetime (minutes)
                    </label>
                    <input
                      type="number"
                      min={15}
                      max={1440}
                      required
                      disabled={!isSuperAdmin}
                      value={settingsDraft.sessionTtlMinutes}
                      onChange={(e) =>
                        setSettingsDraft((s) => ({
                          ...s,
                          sessionTtlMinutes: Number(e.target.value),
                        }))
                      }
                      className="mt-1.5 h-10 w-full rounded-lg border border-[#E2E8F0] px-3 font-mono text-sm tabular-nums disabled:bg-[#F8FAFC]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#334155]">
                      Idle Timeout (minutes)
                    </label>
                    <input
                      type="number"
                      min={5}
                      max={240}
                      required
                      disabled={!isSuperAdmin}
                      value={settingsDraft.idleTimeoutMinutes}
                      onChange={(e) =>
                        setSettingsDraft((s) => ({
                          ...s,
                          idleTimeoutMinutes: Number(e.target.value),
                        }))
                      }
                      className="mt-1.5 h-10 w-full rounded-lg border border-[#E2E8F0] px-3 font-mono text-sm tabular-nums disabled:bg-[#F8FAFC]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 border-t border-[#E2E8F0] pt-5 sm:grid-cols-2">
                  <div className="flex items-start gap-2.5 text-xs text-[#475569]">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#059669]" />
                    <div>
                      <p className="font-semibold text-[#0B1736]">Public Super Admin Registration</p>
                      <p>Disabled permanently at the API and authorization layer.</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-2.5 text-xs text-[#475569]">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#059669]" />
                    <div>
                      <p className="font-semibold text-[#0B1736]">Identity Provider</p>
                      <p>{data.settings.ssoProvider}</p>
                    </div>
                  </div>
                </div>

                {isSuperAdmin && (
                  <div className="flex items-center justify-between border-t border-[#E2E8F0] pt-5">
                    <p className="text-xs text-[#64748B]">
                      Last updated {formatDateTime(data.settings.updatedAt)}
                      {data.settings.updatedByEmail
                        ? ` by ${data.settings.updatedByEmail}`
                        : ''}
                    </p>
                    <button
                      type="submit"
                      disabled={savingSettings}
                      className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#1A4ED8] px-5 text-sm font-medium text-white hover:bg-[#153EB0] disabled:opacity-50 cursor-pointer"
                    >
                      {savingSettings && <Loader2 className="h-4 w-4 animate-spin" />}
                      Save Policies
                    </button>
                  </div>
                )}
              </form>
            </div>
          )}

          {/* AUDIT LOG TAB */}
          {activeTab === 'audit' && (
            <div className="space-y-6">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                <div>
                  <h1 className="text-2xl font-bold tracking-tight text-[#0B1736]">Audit Log</h1>
                  <p className="mt-1 text-sm text-[#475569]">
                    Recorded authentication, access, roadmap, and configuration events.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#94A3B8]" />
                    <input
                      type="text"
                      value={auditSearch}
                      onChange={(e) => setAuditSearch(e.target.value)}
                      placeholder="Filter actor or event..."
                      className="h-9 w-52 rounded-lg border border-[#E2E8F0] bg-white pl-8 pr-3 text-xs"
                    />
                  </div>
                  <select
                    value={auditCategory}
                    onChange={(e) => setAuditCategory(e.target.value)}
                    className="h-9 rounded-lg border border-[#E2E8F0] bg-white px-3 text-xs"
                  >
                    <option value="all">All categories</option>
                    <option value="auth">Authentication</option>
                    <option value="access">Access</option>
                    <option value="roadmap">Roadmap</option>
                    <option value="settings">Settings</option>
                    <option value="assistant">Assistant</option>
                  </select>
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-[#E2E8F0] bg-white">
                <table className="w-full min-w-[760px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-medium text-[#64748B]">
                      <th className="px-4 py-3">Timestamp</th>
                      <th className="px-4 py-3">Actor</th>
                      <th className="px-4 py-3">Action</th>
                      <th className="px-4 py-3">Outcome</th>
                      <th className="px-4 py-3">Detail</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {filteredAudit.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-10 text-center text-sm text-[#64748B]">
                          No audit events match your filter.
                        </td>
                      </tr>
                    ) : (
                      filteredAudit.map((entry) => (
                        <tr key={entry.id} className="hover:bg-[#F8FAFC]">
                          <td className="px-4 py-3 font-mono text-xs text-[#64748B] tabular-nums whitespace-nowrap">
                            {formatDateTime(entry.createdAt)}
                          </td>
                          <td className="px-4 py-3 text-xs">
                            <p className="font-medium text-[#0B1736]">{entry.actorEmail}</p>
                            <p className="text-[#64748B]">{formatRole(entry.actorRole)}</p>
                          </td>
                          <td className="px-4 py-3 text-xs font-medium text-[#0B1736] whitespace-nowrap">
                            {entry.action}
                          </td>
                          <td className="px-4 py-3 text-xs font-medium whitespace-nowrap">
                            <span
                              className={
                                entry.outcome === 'success'
                                  ? 'text-[#059669]'
                                  : entry.outcome === 'denied'
                                  ? 'text-[#DC2626]'
                                  : 'text-[#D97706]'
                              }
                            >
                              {entry.outcome.charAt(0).toUpperCase() + entry.outcome.slice(1)}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-xs text-[#475569]">{entry.detail}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* DATABASE SCHEMA TAB */}
          {activeTab === 'database' && (
            <div className="space-y-6">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-[#0B1736]">
                  Database Schema & Migrations
                </h1>
                <p className="mt-1 text-sm text-[#475569]">
                  PostgreSQL tables managed via Drizzle ORM (`src/db/schema.ts` and
                  `src/db/drizzle.config.ts`).
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <div className="divide-y divide-[#E2E8F0] rounded-xl border border-[#E2E8F0] bg-white lg:col-span-5">
                  {data.schema.map((tbl) => (
                    <button
                      key={tbl.tableName}
                      type="button"
                      onClick={() => setExpandedTable(tbl.tableName)}
                      className={`flex w-full items-center justify-between px-4 py-3.5 text-left transition-colors cursor-pointer ${
                        expandedTable === tbl.tableName
                          ? 'bg-[#EFF5FF] text-[#1A4ED8]'
                          : 'hover:bg-[#F8FAFC] text-[#0B1736]'
                      }`}
                    >
                      <span className="font-mono text-xs font-semibold">{tbl.tableName}</span>
                      <span className="font-mono text-xs text-[#64748B] tabular-nums">
                        {tbl.columnCount} cols · {tbl.rowCount} rows
                      </span>
                    </button>
                  ))}
                </div>

                <div className="overflow-x-auto rounded-xl border border-[#E2E8F0] bg-white lg:col-span-7">
                  {(() => {
                    const selected =
                      data.schema.find((t) => t.tableName === expandedTable) ?? data.schema[0];
                    if (!selected) {
                      return (
                        <div className="p-8 text-center text-sm text-[#64748B]">
                          No schema metadata found.
                        </div>
                      );
                    }
                    return (
                      <div>
                        <div className="border-b border-[#E2E8F0] px-5 py-4">
                          <h2 className="font-mono text-sm font-semibold text-[#0B1736]">
                            public.{selected.tableName}
                          </h2>
                          <p className="mt-0.5 text-xs text-[#64748B] tabular-nums">
                            {selected.columnCount} columns · {selected.rowCount} records
                          </p>
                        </div>
                        <table className="w-full border-collapse text-left text-xs">
                          <thead>
                            <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] font-medium text-[#64748B]">
                              <th className="px-5 py-2.5">Column</th>
                              <th className="px-5 py-2.5">PostgreSQL Type</th>
                              <th className="px-5 py-2.5">Nullable</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#E2E8F0]">
                            {selected.columns.map((col) => (
                              <tr key={col.columnName}>
                                <td className="px-5 py-2.5 font-mono font-medium text-[#0B1736]">
                                  {col.columnName}
                                </td>
                                <td className="px-5 py-2.5 font-mono text-[#475569]">
                                  {col.dataType}
                                </td>
                                <td className="px-5 py-2.5 text-[#64748B]">
                                  {col.isNullable === 'YES' ? 'Yes' : 'Not null'}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    );
                  })()}
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
