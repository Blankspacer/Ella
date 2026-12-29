import { Suspense } from 'react';
import { AdminLoginView } from '@/components/AdminLoginView';

export const dynamic = 'force-dynamic';

export default function AdminLoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#F7F9FC] text-sm text-[#64748B]">
          Loading sign-in portal...
        </div>
      }
    >
      <AdminLoginView />
    </Suspense>
  );
}
