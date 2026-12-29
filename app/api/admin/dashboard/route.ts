import { NextResponse } from 'next/server';
import { requireAdminSession } from '@/src/lib/auth-server.ts';
import {
  getActiveSessionCount,
  getAdminUsersAndAllowlist,
  getAuditLogs,
  getCompanySettings,
  getDatabaseSchemaSummary,
  getSprintPhases,
} from '@/src/db/queries.ts';

export async function GET(req: Request) {
  try {
    const check = await requireAdminSession(req);
    if (!check.ok) {
      return NextResponse.json(
        { error: check.error, code: check.code },
        { status: check.status }
      );
    }

    const [settings, phases, audit, access, activeSessions, schema] =
      await Promise.all([
        getCompanySettings(),
        getSprintPhases(),
        getAuditLogs(100),
        getAdminUsersAndAllowlist(),
        getActiveSessionCount(),
        getDatabaseSchemaSummary(),
      ]);

    const completedPhases = phases.filter((p) => p.status === 'completed').length;
    const inProgressPhases = phases.filter((p) => p.status === 'in_progress').length;

    return NextResponse.json({
      session: {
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
      },
      metrics: {
        totalPhases: phases.length,
        completedPhases,
        inProgressPhases,
        authorizedAdmins: access.allowlist.filter((e) => e.isActive).length,
        registeredAdmins: access.users.filter((u) => u.isActive).length,
        activeSessions,
        auditEvents: audit.length,
      },
      settings,
      phases,
      auditLogs: audit,
      access,
      schema,
    });
  } catch (error) {
    console.error('GET /api/admin/dashboard error:', error);
    return NextResponse.json(
      { error: 'Unable to load Control Center data.' },
      { status: 500 }
    );
  }
}
