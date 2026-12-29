import { NextResponse } from 'next/server';
import { requireAdminSession } from '@/src/lib/auth-server.ts';
import { logAuditEvent, revokeSessionByKey } from '@/src/db/queries.ts';

export async function POST(req: Request) {
  try {
    const check = await requireAdminSession(req);
    if (!check.ok) {
      // Treat already-expired/missing session gracefully on logout
      return NextResponse.json({ ok: true });
    }

    await revokeSessionByKey(check.context.session.sessionKey);
    await logAuditEvent({
      actorEmail: check.context.user.email,
      actorRole: check.context.user.role,
      category: 'auth',
      action: 'Super Admin sign-out',
      outcome: 'success',
      detail: `Signed out and revoked session ${check.context.session.sessionKey}.`,
    });

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('POST /api/auth/logout error:', error);
    return NextResponse.json(
      { error: 'Failed to revoke session.' },
      { status: 500 }
    );
  }
}
