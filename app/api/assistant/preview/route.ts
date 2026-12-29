import { NextResponse } from 'next/server';
import { z } from 'zod';
import { getPublicOverview } from '@/src/db/queries.ts';
import { ELLA_MODEL, getGeminiClient } from '@/src/lib/gemini.ts';

const promptSchema = z.object({
  message: z.string().trim().min(2).max(800),
});

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => null);
    const parsed = promptSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Please enter a short question for ELLA.' },
        { status: 400 }
      );
    }

    const overview = await getPublicOverview();
    const roadmapLines = overview.phases
      .map(
        (p) =>
          `Day ${p.dayNumber}, Phase ${String(p.phaseNumber).padStart(2, '0')} (${p.status}): ${p.title} — ${p.summary}`
      )
      .join('\n');

    const systemInstruction = `You are ELLA, an intelligent, warm, concise AI employee onboarding and workplace assistant built for ${overview.settings?.companyName ?? 'ELLA Workplace'}.
You are currently in the Day 01 Foundation preview. Answer questions about ELLA's purpose, how new employees will onboard, and the 8-day / 15-phase development roadmap clearly in 2–4 crisp paragraphs or short bullet points. Do not invent private employee records or reveal secrets.
Current sprint roadmap:
${roadmapLines}`;

    const ai = getGeminiClient();
    const interaction = await ai.interactions.create({
      model: ELLA_MODEL,
      input: parsed.data.message,
      system_instruction: systemInstruction,
      store: false,
    });

    const reply =
      interaction.output_text?.trim() ||
      'I could not generate a response for that question right now. Please try rephrasing.';

    return NextResponse.json({ reply });
  } catch (error) {
    console.error('POST /api/assistant/preview error:', error);
    return NextResponse.json(
      {
        error:
          'ELLA could not reach the AI service right now. Please verify the Gemini API key is configured in Settings > Secrets.',
      },
      { status: 502 }
    );
  }
}
