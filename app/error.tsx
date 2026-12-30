'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { AlertCircle } from 'lucide-react';

export default function GlobalRouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Unhandled route error:', error);
  }, [error]);

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#F7F9FC] px-6 text-center text-[#0B1736]">
      <div className="max-w-md border border-[#E2E8F0] bg-white p-10">
        <div className="mx-auto flex h-11 w-11 items-center justify-center bg-[#EFF5FF] text-[#1A4ED8]">
          <AlertCircle className="h-5 w-5" />
        </div>
        <h1 className="mt-4 text-2xl font-semibold tracking-tight text-[#0B1736]">
          Something went wrong
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-[#475569]">
          An unexpected error occurred while loading this view. You can retry now or return to the ELLA workspace.
        </p>
        <div className="mt-7 flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={reset}
            className="inline-flex h-10 cursor-pointer items-center justify-center bg-[#1A4ED8] px-5 text-sm font-medium text-white transition-colors hover:bg-[#153EB0]"
          >
            Try again
          </button>
          <Link
            href="/"
            className="inline-flex h-10 items-center justify-center border border-[#CBD5E1] bg-white px-5 text-sm font-medium text-[#0B1736] transition-colors hover:bg-[#F8FAFC]"
          >
            Return home
          </Link>
        </div>
      </div>
    </main>
  );
}
