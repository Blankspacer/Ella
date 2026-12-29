import { NextResponse } from 'next/server';
import { getPublicOverview } from '@/src/db/queries.ts';

export async function GET() {
  try {
    const data = await getPublicOverview();
    return NextResponse.json(data);
  } catch (error) {
    console.error('GET /api/overview error:', error);
    return NextResponse.json(
      { error: 'Unable to load workspace overview right now.' },
      { status: 500 }
    );
  }
}
