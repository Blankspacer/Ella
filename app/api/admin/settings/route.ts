import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdminSession } from '@/src/lib/auth-server.ts';
import { logAuditEvent, updateCompanySettings } from '@/src/db/queries.ts';

const settingsSchema = z.object({
  companyName: z.string().trim().min(2).max(80),
  assistantName: z.string().trim().min(2).max(40),
  welcomeGreeting: z.string().trim().min(10).max(500),
  allowedDomain: z.string().trim().max(100),
  sessionTtlMinutes: z.number().int().min(15).max(1440),
  idleTimeoutMinutes: z.number().int().min(5).max(240),
});

export async function PATCH(req: Request) {
  try {
    const check = await requireAdminSession(req, { requireSuperAdmin: true });
    if (!check.ok) {
      return NextResponse.json(
        { error: check.error, code: check.code },
        { status: check.status }
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = settingsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Please check your workspace settings values and try again.' },
        { status: 400 }
      );
    }

    const updated = await updateCompanySettings(
      parsed.data,
      check.context.user.email
    );

    await logAuditEvent({
      actorEmail: check.context.user.email,
      actorRole: check.context.user.role,
      category: 'settings',
      action: 'Workspace settings updated',
      outcome: 'success',
      detail: `Updated "${parsed.data.companyName}" policy (TTL ${parsed.data.sessionTtlMinutes}m, idle ${parsed.data.idleTimeoutMinutes}m).`,
    });

    return NextResponse.json({ settings: updated });
  } catch (error) {
    console.error('PATCH /api/admin/settings error:', error);
    return NextResponse.json(
      { error: 'Unable to save workspace settings.' },
      { status: 500 }
    );
  }
}
