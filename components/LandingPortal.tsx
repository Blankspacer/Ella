'use client';

import { useState, useMemo, useRef, FormEvent } from 'react';
import Link from 'next/link';
import { motion } from 'motion/react';
import Markdown from 'react-markdown';
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Clock,
  Lock,
  Send,
  ShieldCheck,
  KeyRound,
  Layers,
} from 'lucide-react';
import { EllaAvatar } from './EllaAvatar';
import type { PublicSettings, SprintPhase } from '@/src/lib/types';

interface LandingPortalProps {
  settings: PublicSettings | null;
  phases: SprintPhase[];
  loadError?: string | null;
}

const STARTER_PROMPTS = [
  'What is covered on Day 01?',
  'How does ELLA help new employees on their first week?',
  'Why is public Super Admin registration disabled?',
];

export function LandingPortal({ settings, phases, loadError }: LandingPortalProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | 'completed' | 'in_progress' | 'planned'>('all');
  const [expandedDay, setExpandedDay] = useState<number>(1);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const msgSeqRef = useRef(1);
  const [messages, setMessages] = useState<
    Array<{ id: string; role: 'user' | 'assistant'; content: string }>
  >([
    {
      id: 'welcome-0',
      role: 'assistant',
      content:
        settings?.welcomeGreeting ??
        'Welcome aboard. I am ELLA, your AI workplace assistant. Ask me about our onboarding roadmap, foundation architecture, or Day 01 milestones.',
    },
  ]);

  const completedCount = useMemo(
    () => phases.filter((p) => p.status === 'completed').length,
    [phases]
  );

  const dayGroups = useMemo(() => {
    const filtered =
      statusFilter === 'all' ? phases : phases.filter((p) => p.status === statusFilter);
    const map = new Map<number, { dayNumber: number; dayTitle: string; phases: SprintPhase[] }>();
    for (const phase of filtered) {
      const existing = map.get(phase.dayNumber) ?? {
        dayNumber: phase.dayNumber,
        dayTitle: phase.dayTitle,
        phases: [],
      };
      existing.phases.push(phase);
      map.set(phase.dayNumber, existing);
    }
    return Array.from(map.values()).sort((a, b) => a.dayNumber - b.dayNumber);
  }, [phases, statusFilter]);

  const dayOnePhases = useMemo(
    () => phases.filter((p) => p.dayNumber === 1),
    [phases]
  );

  async function submitPreviewQuestion(promptText: string) {
    const trimmed = promptText.trim();
    if (!trimmed || chatLoading) return;
    setChatError(null);
    setChatInput('');
    const userId = `u-${msgSeqRef.current++}`;
    setMessages((prev) => [...prev, { id: userId, role: 'user', content: trimmed }]);
    setChatLoading(true);
    try {
      const res = await fetch('/api/assistant/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) {
        setChatError(data.error ?? 'Unable to reach ELLA right now.');
        return;
      }
      const assistantId = `a-${msgSeqRef.current++}`;
      setMessages((prev) => [
        ...prev,
        { id: assistantId, role: 'assistant', content: data.reply },
      ]);
    } catch {
      setChatError('Connection interrupted. Please try sending your question again.');
    } finally {
      setChatLoading(false);
    }
  }

  function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    void submitPreviewQuestion(chatInput);
  }

  function renderStatusLabel(status: SprintPhase['status']) {
    if (status === 'completed') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#059669] whitespace-nowrap">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          Completed
        </span>
      );
    }
    if (status === 'in_progress') {
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#D97706] whitespace-nowrap">
          <Clock className="h-3.5 w-3.5 shrink-0" />
          In Progress
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#64748B] whitespace-nowrap">
        <Circle className="h-3 w-3 shrink-0" />
        Planned
      </span>
    );
  }

  return (
    <div className="min-h-screen bg-white text-[#0B1736]">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 border-b border-[#E2E8F0] bg-white/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-6 lg:px-8">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0"
          >
            <EllaAvatar size="logo" />
            <span className="font-display text-xl font-bold tracking-tight text-[#0B1736]">
              ELLA
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#475569]">
            <a
              href="#foundation"
              className="hover:text-[#0B1736] transition-colors whitespace-nowrap shrink-0"
            >
              Overview
            </a>
            <a
              href="#roadmap"
              className="hover:text-[#0B1736] transition-colors whitespace-nowrap shrink-0"
            >
              Roadmap
            </a>
            <a
              href="#assistant"
              className="hover:text-[#0B1736] transition-colors whitespace-nowrap shrink-0"
            >
              Assistant
            </a>
            <a
              href="#security"
              className="hover:text-[#0B1736] transition-colors whitespace-nowrap shrink-0"
            >
              Security
            </a>
          </nav>

          <Link
            href="/admin/login"
            className="inline-flex items-center gap-2 rounded-lg bg-[#1A4ED8] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#153EB0] whitespace-nowrap shrink-0"
          >
            Control Center
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </header>

      <main>
        {/* Hero Section */}
        <section className="relative overflow-hidden border-b border-[#E2E8F0] bg-gradient-to-b from-white via-[#F8FBFF] to-white">
          <div className="mx-auto max-w-7xl px-6 py-14 lg:px-8 lg:py-16">
            <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                className="flex flex-col justify-center lg:col-span-6"
              >
                <p className="mb-4 text-xs font-medium text-[#1A4ED8]">
                  {settings?.companyName ?? 'ELLA Workplace'} · Day 01 Foundation · 8-day build sprint
                </p>
                <h1 className="max-w-xl text-4xl font-bold leading-[1.08] tracking-tight text-[#0B1736] sm:text-5xl lg:text-[3.5rem] [text-wrap:balance]">
                  Meet ELLA, your AI workplace assistant.
                </h1>
                <p className="mt-6 max-w-lg text-base leading-relaxed text-[#475569] sm:text-lg">
                  An employee onboarding platform where new hires sign in, learn about the company,
                  configure their workstation, discover colleagues, review policies, and finish
                  onboarding with minimal HR assistance.
                </p>
                <div className="mt-8 flex flex-wrap items-center gap-4">
                  <Link
                    href="/admin/login"
                    className="inline-flex items-center gap-2 rounded-lg bg-[#0B1736] px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-[#1E293B] whitespace-nowrap"
                  >
                    Open Super Admin Console
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                  <a
                    href="#assistant"
                    className="inline-flex items-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-6 py-3 text-sm font-medium text-[#0B1736] transition-colors hover:bg-[#F7F9FC] whitespace-nowrap"
                  >
                    Ask ELLA a question
                  </a>
                </div>
              </motion.div>

              <motion.div
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
                className="relative flex items-center justify-center lg:col-span-6"
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-4 rounded-full bg-[radial-gradient(circle_at_center,rgba(56,189,248,0.22),rgba(26,78,216,0.10)_45%,transparent_72%)]"
                />
                <EllaAvatar size="hero" className="relative z-10" />
              </motion.div>
            </div>

            {/* Full-width 4-column Sprint Summary Strip */}
            <div className="mt-14 grid grid-cols-2 divide-y divide-[#E2E8F0] border-t border-[#E2E8F0] pt-8 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
              <div className="pb-6 pr-6 sm:pb-0">
                <p className="font-mono text-3xl font-semibold text-[#0B1736] tabular-nums">08</p>
                <p className="mt-1.5 text-sm text-[#475569]">Development days</p>
              </div>
              <div className="pb-6 pl-0 sm:pb-0 sm:pl-6 sm:pr-6">
                <p className="font-mono text-3xl font-semibold text-[#0B1736] tabular-nums">
                  {String(phases.length || 15).padStart(2, '0')}
                </p>
                <p className="mt-1.5 text-sm text-[#475569]">Sprint phases</p>
              </div>
              <div className="pt-6 pr-6 sm:pt-0 sm:pl-6">
                <p className="font-mono text-3xl font-semibold text-[#1A4ED8] tabular-nums">
                  {String(completedCount).padStart(2, '0')}
                </p>
                <p className="mt-1.5 text-sm text-[#475569]">Phases completed</p>
              </div>
              <div className="pt-6 pl-0 sm:pt-0 sm:pl-6">
                <p className="font-mono text-3xl font-semibold text-[#0B1736]">SSO</p>
                <p className="mt-1.5 text-sm text-[#475569]">Protected admin access</p>
              </div>
            </div>
          </div>
        </section>

        {loadError && (
          <div className="mx-auto max-w-7xl px-6 pt-6 lg:px-8">
            <div className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B]">
              {loadError}
            </div>
          </div>
        )}

        {/* Section 01: Day 01 Foundation */}
        <section id="foundation" className="border-b border-[#E2E8F0] bg-[#F7F9FC] py-20">
          <div className="mx-auto max-w-7xl px-6 lg:px-8">
            <div className="max-w-2xl">
              <p className="text-xs font-medium text-[#1A4ED8]">Day 01 · Active Sprint Milestone</p>
              <h2 className="mt-2 text-3xl font-bold tracking-tight text-[#0B1736]">
                Foundation and Super Admin Authentication
              </h2>
              <p className="mt-3 text-base leading-relaxed text-[#475569]">
                This accelerated 8-day sprint delivers 2 phases per day across 15 total phases,
                ending with a complete system review. Day 01 establishes the core platform and
                locks down owner access.
              </p>
            </div>

            <div className="mt-12 grid grid-cols-1 gap-8 lg:grid-cols-2">
              {dayOnePhases.map((phase) => (
                <div
                  key={phase.phaseNumber}
                  className="flex flex-col rounded-xl border border-[#E2E8F0] bg-white p-8"
                >
                  <div className="flex items-center justify-between gap-4 border-b border-[#E2E8F0] pb-4">
                    <span className="font-mono text-xs font-medium text-[#475569] tabular-nums">
                      Phase {String(phase.phaseNumber).padStart(2, '0')}
                    </span>
                    {renderStatusLabel(phase.status)}
                  </div>
                  <h3 className="mt-5 text-xl font-semibold text-[#0B1736]">
                    {phase.title}
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-[#475569]">
                    {phase.summary}
                  </p>
                  <ul className="mt-6 space-y-2.5 border-t border-[#E2E8F0] pt-5 text-sm text-[#334155]">
                    {phase.deliverables.map((item) => (
                      <li key={item} className="flex items-start gap-2.5">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#059669]" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-auto pt-6 text-xs leading-relaxed text-[#475569]">
                    <span className="font-semibold text-[#0B1736]">Expected result: </span>
                    {phase.expectedResult}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Section 02: 8-Day / 15-Phase Roadmap */}
        <section id="roadmap" className="border-b border-[#E2E8F0] bg-white py-20">
          <div className="mx-auto max-w-7xl px-6 lg:px-8">
            <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
              <div className="max-w-2xl">
                <p className="text-xs font-medium text-[#1A4ED8]">Development Schedule</p>
                <h2 className="mt-2 text-3xl font-bold tracking-tight text-[#0B1736]">
                  8-day roadmap across 15 phases
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-[#475569]">
                  Phase statuses sync directly from PostgreSQL and can be updated inside the
                  protected Super Admin Control Center.
                </p>
              </div>

              <div className="inline-flex items-center gap-1 rounded-lg bg-[#F1F5F9] p-1 self-start">
                {(
                  [
                    ['all', 'All'],
                    ['completed', 'Completed'],
                    ['in_progress', 'In Progress'],
                    ['planned', 'Planned'],
                  ] as const
                ).map(([value, label]) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setStatusFilter(value)}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      statusFilter === value
                        ? 'bg-white text-[#0B1736] shadow-sm'
                        : 'text-[#475569] hover:text-[#0B1736]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-10 divide-y divide-[#E2E8F0] border-y border-[#E2E8F0]">
              {dayGroups.length === 0 ? (
                <div className="py-12 text-center text-sm text-[#64748B]">
                  No phases match the selected status filter yet.
                </div>
              ) : (
                dayGroups.map((group) => {
                  const isOpen = expandedDay === group.dayNumber || statusFilter !== 'all';
                  const doneInDay = group.phases.filter((p) => p.status === 'completed').length;
                  return (
                    <div key={group.dayNumber} className="py-5">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedDay(expandedDay === group.dayNumber ? -1 : group.dayNumber)
                        }
                        className="flex w-full items-center justify-between gap-4 text-left cursor-pointer"
                      >
                        <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                          <span className="font-mono text-xs font-medium text-[#1A4ED8] tabular-nums">
                            Day {String(group.dayNumber).padStart(2, '0')}
                          </span>
                          <span className="text-base font-semibold text-[#0B1736]">
                            {group.dayTitle}
                          </span>
                          <span className="text-xs text-[#64748B] tabular-nums">
                            {doneInDay}/{group.phases.length} completed
                          </span>
                        </div>
                        {isOpen ? (
                          <ChevronUp className="h-4 w-4 shrink-0 text-[#64748B]" />
                        ) : (
                          <ChevronDown className="h-4 w-4 shrink-0 text-[#64748B]" />
                        )}
                      </button>

                      {isOpen && (
                        <div className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-2">
                          {group.phases.map((phase) => (
                            <div
                              key={phase.phaseNumber}
                              className="rounded-lg bg-[#F7F9FC] p-5"
                            >
                              <div className="flex items-center justify-between gap-3">
                                <span className="font-mono text-xs text-[#64748B] tabular-nums">
                                  Phase {String(phase.phaseNumber).padStart(2, '0')}
                                </span>
                                {renderStatusLabel(phase.status)}
                              </div>
                              <h3 className="mt-2 text-sm font-semibold text-[#0B1736]">
                                {phase.title}
                              </h3>
                              <p className="mt-1.5 text-xs leading-relaxed text-[#475569]">
                                {phase.summary}
                              </p>
                              <p className="mt-3 text-xs text-[#334155]">
                                <span className="font-medium text-[#0B1736]">Outcome: </span>
                                {phase.expectedResult}
                              </p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </section>

        {/* Section 03: Ask ELLA Preview */}
        <section id="assistant" className="border-b border-[#E2E8F0] bg-[#F7F9FC] py-20">
          <div className="mx-auto max-w-7xl px-6 lg:px-8">
            <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-start">
              <div className="lg:col-span-5">
                <p className="text-xs font-medium text-[#1A4ED8]">Interactive Preview</p>
                <h2 className="mt-2 text-3xl font-bold tracking-tight text-[#0B1736]">
                  Ask ELLA about the onboarding plan
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-[#475569]">
                  Try asking ELLA about Day 01 milestones, future phases, or how new employees
                  will interact with the assistant. Full persistent conversations live inside the
                  Control Center.
                </p>

                <div className="mt-6 space-y-2">
                  <p className="text-xs font-medium text-[#64748B]">Suggested questions</p>
                  {STARTER_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      disabled={chatLoading}
                      onClick={() => void submitPreviewQuestion(prompt)}
                      className="flex w-full items-center justify-between rounded-lg border border-[#E2E8F0] bg-white px-4 py-2.5 text-left text-sm text-[#0B1736] transition-colors hover:border-[#1A4ED8] hover:text-[#1A4ED8] disabled:opacity-50 cursor-pointer"
                    >
                      <span>{prompt}</span>
                      <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#64748B]" />
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-col rounded-xl border border-[#E2E8F0] bg-white lg:col-span-7">
                <div className="flex items-center gap-3 border-b border-[#E2E8F0] px-5 py-4">
                  <EllaAvatar size="sm" />
                  <div>
                    <p className="text-sm font-semibold text-[#0B1736]">
                      {settings?.assistantName ?? 'ELLA'}
                    </p>
                    <p className="text-xs text-[#64748B]">Onboarding & Workplace Assistant</p>
                  </div>
                </div>

                <div className="max-h-[380px] min-h-[260px] space-y-4 overflow-y-auto px-5 py-5">
                  {messages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`flex items-start gap-2.5 ${
                        msg.role === 'user' ? 'justify-end' : 'justify-start'
                      }`}
                    >
                      {msg.role === 'assistant' && (
                        <EllaAvatar size="sm" className="mt-0.5 h-8 w-8" />
                      )}
                      <div
                        className={`max-w-[82%] rounded-xl px-4 py-3 text-sm leading-relaxed ${
                          msg.role === 'user'
                            ? 'bg-[#0B1736] text-white'
                            : 'bg-[#F7F9FC] text-[#1E293B] border border-[#E2E8F0]'
                        }`}
                      >
                        {msg.role === 'assistant' ? (
                          <div className="ella-prose">
                            <Markdown>{msg.content}</Markdown>
                          </div>
                        ) : (
                          msg.content
                        )}
                      </div>
                    </div>
                  ))}
                  {chatLoading && (
                    <div className="flex justify-start">
                      <div className="rounded-xl border border-[#E2E8F0] bg-[#F7F9FC] px-4 py-3 text-sm text-[#64748B]">
                        ELLA is drafting a response...
                      </div>
                    </div>
                  )}
                </div>

                {chatError && (
                  <div className="mx-5 mb-3 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs text-[#991B1B]">
                    {chatError}
                  </div>
                )}

                <form
                  onSubmit={handleFormSubmit}
                  className="flex items-center gap-2 border-t border-[#E2E8F0] p-4"
                >
                  <input
                    type="text"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder="Ask ELLA a question about Day 01 or employee onboarding..."
                    maxLength={800}
                    className="h-10 flex-1 rounded-lg border border-[#E2E8F0] bg-white px-3.5 text-sm text-[#0B1736] placeholder:text-[#94A3B8] focus:border-[#1A4ED8] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={chatLoading || !chatInput.trim()}
                    className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#1A4ED8] px-4 text-sm font-medium text-white transition-colors hover:bg-[#153EB0] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Send className="h-4 w-4" />
                    Send
                  </button>
                </form>
              </div>
            </div>
          </div>
        </section>

        {/* Section 04: Security Architecture */}
        <section id="security" className="bg-white py-20">
          <div className="mx-auto max-w-7xl px-6 lg:px-8">
            <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
              <div className="max-w-2xl">
                <p className="text-xs font-medium text-[#1A4ED8]">Phase 02 · Access Controls</p>
                <h2 className="mt-2 text-3xl font-bold tracking-tight text-[#0B1736]">
                  Built for secure administrative control
                </h2>
              </div>
              <Link
                href="/admin/login"
                className="inline-flex items-center gap-2 text-sm font-medium text-[#1A4ED8] hover:underline whitespace-nowrap shrink-0"
              >
                Go to Super Admin login
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-8 border-t border-[#E2E8F0] pt-10 md:grid-cols-3">
              <div>
                <KeyRound className="h-5 w-5 text-[#1A4ED8]" />
                <h3 className="mt-4 text-base font-semibold text-[#0B1736]">
                  SSO / OIDC Verification
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#475569]">
                  Every administrative request verifies a signed Google OIDC identity token on the
                  server before checking role permissions.
                </p>
              </div>
              <div>
                <Lock className="h-5 w-5 text-[#1A4ED8]" />
                <h3 className="mt-4 text-base font-semibold text-[#0B1736]">
                  No Public Registration
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#475569]">
                  Self-signup for Super Admin accounts is strictly disabled. Only the configured
                  owner or explicitly authorized emails can enter.
                </p>
              </div>
              <div>
                <Layers className="h-5 w-5 text-[#1A4ED8]" />
                <h3 className="mt-4 text-base font-semibold text-[#0B1736]">
                  Expiring Sessions & Audit Trail
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#475569]">
                  Sessions enforce both absolute lifetime ({settings?.sessionTtlMinutes ?? 480}m)
                  and idle timeout ({settings?.idleTimeoutMinutes ?? 30}m) with instant revocation
                  and immutable audit logs.
                </p>
              </div>
            </div>

            <div className="mt-12 rounded-xl border border-[#E2E8F0] bg-[#F7F9FC] p-6 sm:flex sm:items-center sm:justify-between sm:gap-6">
              <div className="flex items-start gap-3">
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#059669]" />
                <p className="text-sm leading-relaxed text-[#334155]">
                  Note: This is an accelerated MVP sprint schedule. Production deployments with
                  external HRIS and IT provisioning integrations should include full security and
                  integration review prior to company-wide rollout.
                </p>
              </div>
              <Link
                href="/admin/login"
                className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#0B1736] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-[#1E293B] whitespace-nowrap shrink-0 sm:mt-0"
              >
                Sign In
              </Link>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#E2E8F0] bg-white py-8">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-6 text-xs text-[#64748B] sm:flex-row lg:px-8">
          <div className="flex items-center gap-2.5">
            <EllaAvatar size="logo" className="h-7 w-7" />
            <span className="font-display text-sm font-bold text-[#0B1736]">ELLA</span>
            <span aria-hidden="true">·</span>
            <span>AI Workplace & Onboarding Assistant</span>
          </div>
          <div className="flex items-center gap-6">
            <a href="#roadmap" className="hover:text-[#0B1736] transition-colors">
              Roadmap
            </a>
            <a href="#assistant" className="hover:text-[#0B1736] transition-colors">
              Assistant
            </a>
            <Link href="/admin/login" className="hover:text-[#0B1736] transition-colors">
              Super Admin
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
