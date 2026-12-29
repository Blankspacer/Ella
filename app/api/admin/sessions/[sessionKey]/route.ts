import { NextResponse } from 'next/server';
import { eq } from 'drizzle-orm';
import { requireAdminSession } from '@/src/lib/auth-server.ts';
import { db } from '@/src/db/index.ts';
import { adminSessions } from '@/src/db/schema.ts';
import { logAuditEvent, revokeSessionByKey } from '@/src/db/queries.ts';

export async function DELETE(
  req: Request,
  context: { params: Promise<{ sessionKey: string }> }
) {
  try {
    const check = await requireAdminSession(req);
    if (!check.ok) {
      return NextResponse.json(
        { error: check.error, code: check.code },
        { status: check.status }
      );
    }

    const { sessionKey } = await context.params;
    if (!sessionKey || !/^ses_[a-f0-9]{12}$/.test(sessionKey)) {
      return NextResponse.json({ error: 'Invalid session reference.' }, { status: 400 });
    }

    const [target] = await db
      .select()
      .from(adminSessions)
      .where(eq(adminSessions.sessionKey, sessionKey));
    if (!target) {
      return NextResponse.json({ error: 'Session not found.' }, { status: 404 });
    }

    if (
      check.context.user.role !== 'super_admin' &&
      target.userId !== check.context.user.id
    ) {
      return NextResponse.json(
        { error: 'Only a Super Admin can revoke another user session.' },
        { status: 403 }
      );
    }

    const revoked = await revokeSessionByKey(sessionKey);

    await logAuditEvent({
      actorEmail: check.context.user.email,
      actorRole: check.context.user.role,
      category: 'auth',
      action: 'Session revoked',
      outcome: 'warning',
      detail: `Revoked session ${sessionKey}.`,
    });

    return NextResponse.json({ session: revoked });
  } catch (error) {
    console.error('DELETE /api/admin/sessions/[sessionKey] error:', error);
    return NextResponse.json(
      { error: 'Unable to revoke session.' },
      { status: 500 }
    );
  }
}
