import { NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAdminSession } from '@/src/lib/auth-server.ts';
import {
  clearAssistantHistory,
  getAssistantHistory,
  getCompanySettings,
  getSprintPhases,
  logAuditEvent,
  saveAssistantMessage,
} from '@/src/db/queries.ts';
import { ELLA_MODEL, getGeminiClient } from '@/src/lib/gemini.ts';

const messageSchema = z.object({
  message: z.string().trim().min(1).max(2000),
});

export async function GET(req: Request) {
  try {
    const check = await requireAdminSession(req);
    if (!check.ok) {
      return NextResponse.json(
        { error: check.error, code: check.code },
        { status: check.status }
      );
    }

    const messages = await getAssistantHistory(check.context.user.id, 50);
    return NextResponse.json({ messages });
  } catch (error) {
    console.error('GET /api/admin/assistant error:', error);
    return NextResponse.json(
      { error: 'Unable to load conversation history.' },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const check = await requireAdminSession(req);
    if (!check.ok) {
      return NextResponse.json(
        { error: check.error, code: check.code },
        { status: check.status }
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = messageSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Please enter a message for ELLA.' },
        { status: 400 }
      );
    }

    const [settings, phases, history] = await Promise.all([
      getCompanySettings(),
      getSprintPhases(),
      getAssistantHistory(check.context.user.id, 12),
    ]);

    const userMsg = await saveAssistantMessage(
      check.context.user.id,
      'user',
      parsed.data.message
    );

    const roadmapContext = phases
      .map(
        (p) =>
          `Day ${p.dayNumber} · Phase ${String(p.phaseNumber).padStart(2, '0')} [${p.status}]: ${p.title}. Expected result: ${p.expectedResult}${p.notes ? ` Notes: ${p.notes}` : ''}`
      )
      .join('\n');

    const transcript = history
      .map((m) => `${m.role === 'user' ? 'Admin' : 'ELLA'}: ${m.content}`)
      .join('\n');

    const systemInstruction = `You are ELLA, the AI employee onboarding and workplace assistant inside the Super Admin Control Center for ${settings?.companyName ?? 'ELLA Workplace'}.
You are speaking directly with ${check.context.user.fullName} (${check.context.user.role.replace('_', ' ')}).
Help them plan onboarding checklists, draft employee welcome notes, review Day 01–08 sprint phases, design workplace policies, and prepare for Phases 03–15. Keep responses crisp, structured, practical, and free of filler.
Workspace policy context:
- SSO Provider: ${settings?.ssoProvider ?? 'Google OIDC / Firebase Auth'}
- Public Super Admin Registration: Disabled
- Session TTL: ${settings?.sessionTtlMinutes ?? 480} minutes
- Idle Timeout: ${settings?.idleTimeoutMinutes ?? 30} minutes
- Welcome Greeting: ${settings?.welcomeGreeting ?? ''}

Live sprint roadmap from PostgreSQL:
${roadmapContext}`;

    const fullInput = transcript
      ? `Recent conversation:\n${transcript}\n\nAdmin: ${parsed.data.message}\nRespond as ELLA:`
      : parsed.data.message;

    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: ELLA_MODEL,
      input: fullInput,
      system_instruction: systemInstruction,
      store: false,
    });

    const replyText =
      interaction.output_text?.trim() ||
      'I received your request, though I did not produce a text reply. Please try asking again.';

    const assistantMsg = await saveAssistantMessage(
      check.context.user.id,
      'assistant',
      replyText
    );

    await logAuditEvent({
      actorEmail: check.context.user.email,
      actorRole: check.context.user.role,
      category: 'assistant',
      action: 'Consulted ELLA Assistant',
      outcome: 'success',
      detail: `Prompt length: ${parsed.data.message.length} chars.`,
    });

    return NextResponse.json({
      userMessage: userMsg,
      assistantMessage: assistantMsg,
    });
  } catch (error) {
    console.error('POST /api/admin/assistant error:', error);
    return NextResponse.json(
      {
        error:
          'Unable to reach Gemini right now. Please check your API key in Settings > Secrets and try again.',
      },
      { status: 502 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const check = await requireAdminSession(req);
    if (!check.ok) {
      return NextResponse.json(
        { error: check.error, code: check.code },
        { status: check.status }
      );
    }

    await clearAssistantHistory(check.context.user.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error('DELETE /api/admin/assistant error:', error);
    return NextResponse.json(
      { error: 'Unable to clear conversation history.' },
      { status: 500 }
    );
  }
}
