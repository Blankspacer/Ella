import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdminSession } from '@/src/lib/auth-server.ts';
import { logAuditEvent, toggleUserActive } from '@/src/db/queries.ts';

const patchUserSchema = z.object({
  isActive: z.boolean(),
});

export async function PATCH(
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
    const userId = Number(rawId);
    if (!Number.isInteger(userId) || userId <= 0) {
      return NextResponse.json({ error: 'Invalid user ID.' }, { status: 400 });
    }

    const body = await req.json().catch(() => null);
    const parsed = patchUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid payload.' }, { status: 400 });
    }

    if (userId === check.context.user.id && !parsed.data.isActive) {
      return NextResponse.json(
        { error: 'You cannot deactivate your own active Super Admin account.' },
        { status: 400 }
      );
    }

    const updated = await toggleUserActive(userId, parsed.data.isActive);
    if (!updated) {
      return NextResponse.json({ error: 'User not found.' }, { status: 404 });
    }

    await logAuditEvent({
      actorEmail: check.context.user.email,
      actorRole: check.context.user.role,
      category: 'access',
      action: parsed.data.isActive ? 'Admin account reactivated' : 'Admin account deactivated',
      outcome: parsed.data.isActive ? 'success' : 'warning',
      detail: `${updated.email} is now ${parsed.data.isActive ? 'active' : 'deactivated (all sessions revoked)'}.`,
    });

    return NextResponse.json({ user: updated });
  } catch (error) {
    console.error('PATCH /api/admin/users/[id] error:', error);
    return NextResponse.json(
      { error: 'Unable to update administrator account.' },
      { status: 500 }
    );
  }
}
