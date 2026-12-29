import { NextResponse } from 'next/server';
import { requireAdminSession } from '@/src/lib/auth-server.ts';
import { logAuditEvent, removeAllowlistEntry } from '@/src/db/queries.ts';

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const check = await requireAdminSession(req, { requireSuperAdmin: true });
    if (!check.ok) {
      return NextResponse.json(
        { error: check.error, code: check.code },
        { status: check.status }
      );
    }

    const { id: rawId } = await context.params;
    const id = Number(rawId);
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json({ error: 'Invalid allowlist ID.' }, { status: 400 });
    }

    const removed = await removeAllowlistEntry(id);
    if (!removed) {
      return NextResponse.json({ error: 'Allowlist entry not found.' }, { status: 404 });
    }

    await logAuditEvent({
      actorEmail: check.context.user.email,
      actorRole: check.context.user.role,
      category: 'access',
      action: 'Allowlist entry revoked',
      outcome: 'warning',
      detail: `Revoked pre-authorization for ${removed.email}.`,
    });

    return NextResponse.json({ entry: removed });
  } catch (error) {
    console.error('DELETE /api/admin/access/[id] error:', error);
    return NextResponse.json(
      { error: 'Unable to revoke allowlist entry.' },
      { status: 500 }
    );
  }
}
