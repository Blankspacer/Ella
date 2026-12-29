import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdminSession } from '@/src/lib/auth-server.ts';
import { logAuditEvent, upsertAllowlistEntry } from '@/src/db/queries.ts';

const inviteSchema = z.object({
  email: z.string().trim().email().max(160),
  role: z.enum(['super_admin', 'hr_admin', 'it_admin']),
  notes: z.string().trim().max(240).default(''),
});

export async function POST(req: Request) {
  try {
    const check = await requireAdminSession(req, { requireSuperAdmin: true });
    if (!check.ok) {
      return NextResponse.json(
        { error: check.error, code: check.code },
        { status: check.status }
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = inviteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Please provide a valid email address and role.' },
        { status: 400 }
      );
    }

    const entry = await upsertAllowlistEntry({
      email: parsed.data.email,
      role: parsed.data.role,
      notes: parsed.data.notes,
      invitedByEmail: check.context.user.email,
    });

    await logAuditEvent({
      actorEmail: check.context.user.email,
      actorRole: check.context.user.role,
      category: 'access',
      action: 'Admin email authorized',
      outcome: 'success',
      detail: `Authorized ${entry.email} with role ${entry.role}.`,
    });

    return NextResponse.json({ entry }, { status: 201 });
  } catch (error) {
    console.error('POST /api/admin/access error:', error);
    return NextResponse.json(
      { error: 'Unable to authorize administrator email.' },
      { status: 500 }
    );
  }
}
