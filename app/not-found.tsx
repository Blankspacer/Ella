import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-[#F7F9FC] px-6 text-center text-[#0B1736]">
      <div className="max-w-md border border-[#E2E8F0] bg-white p-10">
        <p className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-[#1A4ED8]">
          404
        </p>
        <h1 className="mt-3 text-2xl font-semibold tracking-tight text-[#0B1736]">
          Page not found
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-[#475569]">
          The page you are looking for does not exist or has been moved inside the ELLA workspace.
        </p>
        <div className="mt-7 flex items-center justify-center gap-3">
          <Link
            href="/"
            className="inline-flex h-10 items-center justify-center bg-[#1A4ED8] px-5 text-sm font-medium text-white transition-colors hover:bg-[#153EB0]"
          >
            Back to ELLA
          </Link>
          <Link
            href="/admin/login"
            className="inline-flex h-10 items-center justify-center border border-[#CBD5E1] bg-white px-5 text-sm font-medium text-[#0B1736] transition-colors hover:bg-[#F8FAFC]"
          >
            Admin Sign-In
          </Link>
        </div>
      </div>
    </main>
  );
}
