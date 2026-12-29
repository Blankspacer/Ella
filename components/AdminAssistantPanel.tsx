'use client';

import { useState, useEffect, useRef, FormEvent } from 'react';
import Markdown from 'react-markdown';
import { Loader2, Send, Trash2 } from 'lucide-react';
import { authFetch } from '@/src/lib/firebase';
import { EllaAvatar } from './EllaAvatar';
import type { AssistantChatMessage } from '@/src/lib/types';

function mergeUniqueMessages(
  ...lists: Array<Array<AssistantChatMessage | null | undefined>>
): AssistantChatMessage[] {
  const byId = new Map<number, AssistantChatMessage>();
  for (const list of lists) {
    for (const msg of list) {
      if (msg && typeof msg.id === 'number') {
        byId.set(msg.id, msg);
      }
    }
  }
  return Array.from(byId.values()).sort((a, b) => a.id - b.id);
}

interface AdminAssistantPanelProps {
  assistantName: string;
  adminName: string;
  onSessionError: (code: string) => void;
}

const ADMIN_PROMPTS = [
  'Draft a warm day-one welcome note for a new software engineer.',
  'Summarize what remains between Day 02 and Day 08 of the sprint.',
  'List key workstation security checks to include in Phase 07.',
];

export function AdminAssistantPanel({
  assistantName,
  adminName,
  onSessionError,
}: AdminAssistantPanelProps) {
  const [messages, setMessages] = useState<AssistantChatMessage[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [sending, setSending] = useState(false);
  const [input, setInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const onSessionErrorRef = useRef(onSessionError);

  useEffect(() => {
    onSessionErrorRef.current = onSessionError;
  }, [onSessionError]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await authFetch('/api/admin/assistant');
        const data = await res.json();
        if (!res.ok) {
          if (res.status === 401 && data.code) {
            onSessionErrorRef.current(data.code);
            return;
          }
          if (!cancelled) setError(data.error ?? 'Unable to load history.');
          return;
        }
        if (!cancelled) {
          setMessages((prev) => mergeUniqueMessages(prev, data.messages ?? []));
        }
      } catch {
        if (!cancelled) setError('Unable to load assistant history.');
      } finally {
        if (!cancelled) setLoadingHistory(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, sending]);

  async function sendMessage(text: string) {
    const trimmed = text.trim();
    if (!trimmed || sending) return;
    setError(null);
    setInput('');
    setSending(true);
    try {
      const res = await authFetch('/api/admin/assistant', {
        method: 'POST',
        body: JSON.stringify({ message: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 401 && data.code) {
          onSessionError(data.code);
          return;
        }
        setError(data.error ?? 'ELLA could not respond right now.');
        return;
      }
      setMessages((prev) =>
        mergeUniqueMessages(prev, [data.userMessage, data.assistantMessage])
      );
    } catch {
      setError('Request failed. Please try again.');
    } finally {
      setSending(false);
    }
  }

  async function handleClear() {
    setError(null);
    try {
      const res = await authFetch('/api/admin/assistant', { method: 'DELETE' });
      if (!res.ok) {
        setError('Unable to clear conversation history.');
        return;
      }
      setMessages([]);
    } catch {
      setError('Unable to clear conversation history.');
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void sendMessage(input);
  }

  return (
    <div className="flex flex-col rounded-xl border border-[#E2E8F0] bg-white">
      <div className="flex items-center justify-between gap-4 border-b border-[#E2E8F0] px-6 py-4">
        <div className="flex items-center gap-3">
          <EllaAvatar size="sm" />
          <div>
            <h2 className="text-sm font-semibold text-[#0B1736]">
              {assistantName} · Control Center Copilot
            </h2>
            <p className="text-xs text-[#64748B]">
              Conversations are saved privately to your administrator account in PostgreSQL
            </p>
          </div>
        </div>
        {messages.length > 0 && (
          <button
            type="button"
            onClick={() => void handleClear()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] px-3 py-1.5 text-xs font-medium text-[#475569] transition-colors hover:bg-[#FEF2F2] hover:border-[#FECACA] hover:text-[#DC2626] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear chat
          </button>
        )}
      </div>

      <div className="min-h-[380px] max-h-[520px] space-y-4 overflow-y-auto px-6 py-6">
        {loadingHistory ? (
          <div className="flex items-center justify-center py-16 text-sm text-[#64748B]">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Loading saved conversation...
          </div>
        ) : messages.length === 0 ? (
          <div className="mx-auto max-w-lg py-6 text-center">
            <EllaAvatar size="lg" className="mx-auto" />
            <h3 className="mt-4 text-base font-semibold text-[#0B1736]">
              Hello {adminName.split(' ')[0]}, how can I help today?
            </h3>
            <p className="mt-1.5 text-sm text-[#475569]">
              I have live context on your workspace policy settings and all 15 onboarding sprint
              phases.
            </p>
            <div className="mt-6 space-y-2 text-left">
              {ADMIN_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => void sendMessage(prompt)}
                  className="block w-full rounded-lg border border-[#E2E8F0] bg-[#F7F9FC] px-4 py-2.5 text-sm text-[#0B1736] transition-colors hover:border-[#1A4ED8] hover:bg-[#EFF5FF] cursor-pointer"
                >
                  {prompt}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => (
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
                    : 'border border-[#E2E8F0] bg-[#F7F9FC] text-[#1E293B]'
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
          ))
        )}
        {sending && (
          <div className="flex justify-start">
            <div className="inline-flex items-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#F7F9FC] px-4 py-3 text-sm text-[#64748B]">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Thinking...
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {error && (
        <div className="mx-6 mb-3 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs text-[#991B1B]">
          {error}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-2 border-t border-[#E2E8F0] p-4"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask ELLA to draft welcome notes, review phases, or outline policies..."
          maxLength={2000}
          className="h-10 flex-1 rounded-lg border border-[#E2E8F0] bg-white px-3.5 text-sm text-[#0B1736] placeholder:text-[#94A3B8] focus:border-[#1A4ED8] focus:outline-none"
        />
        <button
          type="submit"
          disabled={sending || !input.trim()}
          className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#1A4ED8] px-4 text-sm font-medium text-white transition-colors hover:bg-[#153EB0] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Send className="h-4 w-4" />
          Send
        </button>
      </form>
    </div>
  );
}
