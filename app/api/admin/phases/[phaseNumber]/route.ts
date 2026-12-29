import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdminSession } from '@/src/lib/auth-server.ts';
import { logAuditEvent, updateSprintPhase } from '@/src/db/queries.ts';

const patchPhaseSchema = z.object({
  status: z.enum(['completed', 'in_progress', 'planned']),
  notes: z.string().max(1000).default(''),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ phaseNumber: string }> }
) {
  try {
    const check = await requireAdminSession(req);
    if (!check.ok) {
      return NextResponse.json(
        { error: check.error, code: check.code },
        { status: check.status }
      );
    }

    const { phaseNumber: rawParam } = await context.params;
    const phaseNumber = Number(rawParam);
    if (!Number.isInteger(phaseNumber) || phaseNumber < 1 || phaseNumber > 15) {
      return NextResponse.json({ error: 'Invalid phase number.' }, { status: 400 });
    }

    const body = await req.json().catch(() => null);
    const parsed = patchPhaseSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid phase update payload.' },
        { status: 400 }
      );
    }

    const updated = await updateSprintPhase(phaseNumber, parsed.data);
    if (!updated) {
      return NextResponse.json({ error: 'Phase not found.' }, { status: 404 });
    }

    await logAuditEvent({
      actorEmail: check.context.user.email,
      actorRole: check.context.user.role,
      category: 'roadmap',
      action: `Phase ${String(phaseNumber).padStart(2, '0')} updated`,
      outcome: 'success',
      detail: `Set "${updated.title}" to ${parsed.data.status.replace('_', ' ')}.`,
    });

    return NextResponse.json({ phase: updated });
  } catch (error) {
    console.error('PATCH /api/admin/phases/[phaseNumber] error:', error);
    return NextResponse.json(
      { error: 'Unable to update phase.' },
      { status: 500 }
    );
  }
}
