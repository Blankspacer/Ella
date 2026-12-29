import { NextResponse } from 'next/server';
import {
  requireAdminSession,
  resolveAndCreateAdminSession,
  verifyBearerToken,
} from '@/src/lib/auth-server.ts';

export async function GET(req: Request) {
  try {
    const check = await requireAdminSession(req);
    if (!check.ok) {
      return NextResponse.json(
        { error: check.error, code: check.code },
        { status: check.status }
      );
    }
    return NextResponse.json({
      user: {
        id: check.context.user.id,
        email: check.context.user.email,
        fullName: check.context.user.fullName,
        avatarUrl: check.context.user.avatarUrl,
        role: check.context.user.role,
        lastLoginAt: check.context.user.lastLoginAt,
      },
      session: {
        sessionKey: check.context.session.sessionKey,
        createdAt: check.context.session.createdAt,
        lastActivityAt: check.context.session.lastActivityAt,
        expiresAt: check.context.session.expiresAt,
        idleTimeoutMinutes: check.context.session.idleTimeoutMinutes,
      },
    });
  } catch (error) {
    console.error('GET /api/auth/session error:', error);
    return NextResponse.json(
      { error: 'Unable to verify session right now.' },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const decoded = await verifyBearerToken(req);
    if (!decoded) {
      return NextResponse.json(
        { error: 'Invalid or missing SSO identity token.' },
        { status: 401 }
      );
    }

    const userAgent = req.headers.get('user-agent') ?? 'Unknown browser';
    const result = await resolveAndCreateAdminSession(decoded, userAgent);

    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json({
      sessionToken: result.sessionToken,
      user: result.context.user,
      session: result.context.session,
    });
  } catch (error) {
    console.error('POST /api/auth/session error:', error);
    return NextResponse.json(
      { error: 'Authentication service encountered an error.' },
      { status: 500 }
    );
  }
}
