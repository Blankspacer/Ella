import { desc, eq, isNull, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  adminAllowlist,
  adminSessions,
  assistantMessages,
  auditLogs,
  companySettings,
  sprintPhases,
  users,
} from './schema.ts';
import { SPRINT_PHASES_SEED } from './seed-data.ts';

let seedPromise: Promise<void> | null = null;

function sanitizeError(context: string, error: unknown): Error {
  console.error(`${context}:`, error);
  return new Error('Database operation failed. Please try again later.', { cause: error });
}

export function getConfiguredBootstrapAdmins(): string[] {
  const raw = process.env['SUPER_ADMIN_EMAIL'] ?? '';
  return raw
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter((e) => e.includes('@') && !e.startsWith('my_'));
}

export const DEFAULT_SUPER_ADMIN_EMAIL = 'sneloy@gmail.com';

export async function ensureFoundationSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = (async () => {
      try {
        await db
          .insert(companySettings)
          .values({
            id: 1,
            companyName: 'ELLA Workplace',
            assistantName: 'ELLA',
            welcomeGreeting:
              'Welcome aboard. I am ELLA, your AI workplace assistant. I can guide you through our company foundation, policies, workstation setup, and 8-day onboarding roadmap.',
            allowedDomain: '',
            sessionTtlMinutes: 480,
            idleTimeoutMinutes: 30,
            ssoProvider: 'Google OIDC / Firebase Auth',
            publicRegistrationEnabled: false,
            environment: process.env['NODE_ENV'] === 'production' ? 'production' : 'development',
            updatedByEmail: 'system',
          })
          .onConflictDoNothing({ target: companySettings.id });

        await db
          .insert(adminAllowlist)
          .values({
            email: DEFAULT_SUPER_ADMIN_EMAIL,
            role: 'super_admin',
            notes: 'Primary platform owner',
            invitedByEmail: 'system',
            isActive: true,
          })
          .onConflictDoNothing({ target: adminAllowlist.email });

        for (const phase of SPRINT_PHASES_SEED) {
          await db
            .insert(sprintPhases)
            .values({
              dayNumber: phase.dayNumber,
              dayTitle: phase.dayTitle,
              phaseNumber: phase.phaseNumber,
              title: phase.title,
              summary: phase.summary,
              deliverables: phase.deliverables,
              expectedResult: phase.expectedResult,
              status: phase.status,
              notes: '',
            })
            .onConflictDoNothing({ target: sprintPhases.phaseNumber });
        }

        const existingAudit = await db
          .select({ count: sql<number>`count(*)::int` })
          .from(auditLogs);
        if ((existingAudit[0]?.count ?? 0) === 0) {
          await db.insert(auditLogs).values([
            {
              actorEmail: 'system',
              actorRole: 'system',
              category: 'settings',
              action: 'Foundation initialized',
              outcome: 'success',
              detail:
                'Seeded PostgreSQL schema, company configuration, and 15 sprint roadmap phases.',
            },
            {
              actorEmail: 'system',
              actorRole: 'system',
              category: 'access',
              action: 'Public registration locked',
              outcome: 'success',
              detail:
                'Public Super Admin self-registration is disabled. Access requires SSO/OIDC and allowlist verification.',
            },
          ]);
        }
      } catch (error) {
        seedPromise = null;
        throw sanitizeError('Foundation seed failed', error);
      }
    })();
  }
  await seedPromise;
}

export async function getPublicOverview() {
  try {
    await ensureFoundationSeeded();
    const [settingsRow] = await db
      .select({
        companyName: companySettings.companyName,
        assistantName: companySettings.assistantName,
        welcomeGreeting: companySettings.welcomeGreeting,
        ssoProvider: companySettings.ssoProvider,
        publicRegistrationEnabled: companySettings.publicRegistrationEnabled,
        sessionTtlMinutes: companySettings.sessionTtlMinutes,
        idleTimeoutMinutes: companySettings.idleTimeoutMinutes,
      })
      .from(companySettings)
      .where(eq(companySettings.id, 1));

    const phases = await db
      .select()
      .from(sprintPhases)
      .orderBy(sprintPhases.phaseNumber);

    return {
      settings: settingsRow ?? null,
      phases,
    };
  } catch (error) {
    throw sanitizeError('getPublicOverview failed', error);
  }
}

export async function getCompanySettings() {
  try {
    await ensureFoundationSeeded();
    const [row] = await db
      .select()
      .from(companySettings)
      .where(eq(companySettings.id, 1));
    return row ?? null;
  } catch (error) {
    throw sanitizeError('getCompanySettings failed', error);
  }
}

export async function updateCompanySettings(
  input: {
    companyName: string;
    assistantName: string;
    welcomeGreeting: string;
    allowedDomain: string;
    sessionTtlMinutes: number;
    idleTimeoutMinutes: number;
  },
  actorEmail: string
) {
  try {
    const [updated] = await db
      .update(companySettings)
      .set({
        companyName: input.companyName,
        assistantName: input.assistantName,
        welcomeGreeting: input.welcomeGreeting,
        allowedDomain: input.allowedDomain,
        sessionTtlMinutes: input.sessionTtlMinutes,
        idleTimeoutMinutes: input.idleTimeoutMinutes,
        publicRegistrationEnabled: false,
        updatedByEmail: actorEmail,
        updatedAt: new Date(),
      })
      .where(eq(companySettings.id, 1))
      .returning();
    return updated;
  } catch (error) {
    throw sanitizeError('updateCompanySettings failed', error);
  }
}

export async function logAuditEvent(entry: {
  actorEmail: string;
  actorRole: string;
  category: 'auth' | 'access' | 'roadmap' | 'settings' | 'assistant';
  action: string;
  outcome: 'success' | 'denied' | 'warning';
  detail: string;
}) {
  try {
    await db.insert(auditLogs).values(entry);
  } catch (error) {
    console.error('Failed to write audit log:', error);
  }
}

export async function getAuditLogs(limit = 100) {
  try {
    return await db
      .select()
      .from(auditLogs)
      .orderBy(desc(auditLogs.createdAt))
      .limit(limit);
  } catch (error) {
    throw sanitizeError('getAuditLogs failed', error);
  }
}

export async function getSprintPhases() {
  try {
    await ensureFoundationSeeded();
    return await db
      .select()
      .from(sprintPhases)
      .orderBy(sprintPhases.phaseNumber);
  } catch (error) {
    throw sanitizeError('getSprintPhases failed', error);
  }
}

export async function updateSprintPhase(
  phaseNumber: number,
  updates: { status: 'completed' | 'in_progress' | 'planned'; notes: string }
) {
  try {
    const [updated] = await db
      .update(sprintPhases)
      .set({
        status: updates.status,
        notes: updates.notes,
        updatedAt: new Date(),
      })
      .where(eq(sprintPhases.phaseNumber, phaseNumber))
      .returning();
    return updated ?? null;
  } catch (error) {
    throw sanitizeError('updateSprintPhase failed', error);
  }
}

export async function getAdminUsersAndAllowlist() {
  try {
    const adminUsers = await db
      .select({
        id: users.id,
        uid: users.uid,
        email: users.email,
        fullName: users.fullName,
        avatarUrl: users.avatarUrl,
        role: users.role,
        isActive: users.isActive,
        lastLoginAt: users.lastLoginAt,
        createdAt: users.createdAt,
      })
      .from(users)
      .orderBy(desc(users.createdAt));

    const allowlist = await db
      .select()
      .from(adminAllowlist)
      .orderBy(desc(adminAllowlist.createdAt));

    const sessions = await db
      .select({
        id: adminSessions.id,
        sessionKey: adminSessions.sessionKey,
        userId: adminSessions.userId,
        userEmail: users.email,
        userName: users.fullName,
        userRole: users.role,
        userAgent: adminSessions.userAgent,
        createdAt: adminSessions.createdAt,
        lastActivityAt: adminSessions.lastActivityAt,
        expiresAt: adminSessions.expiresAt,
        idleTimeoutMinutes: adminSessions.idleTimeoutMinutes,
        revokedAt: adminSessions.revokedAt,
      })
      .from(adminSessions)
      .innerJoin(users, eq(adminSessions.userId, users.id))
      .orderBy(desc(adminSessions.createdAt))
      .limit(50);

    return { users: adminUsers, allowlist, sessions };
  } catch (error) {
    throw sanitizeError('getAdminUsersAndAllowlist failed', error);
  }
}

export async function upsertAllowlistEntry(input: {
  email: string;
  role: 'super_admin' | 'hr_admin' | 'it_admin';
  notes: string;
  invitedByEmail: string;
}) {
  try {
    const normalized = input.email.trim().toLowerCase();
    const [entry] = await db
      .insert(adminAllowlist)
      .values({
        email: normalized,
        role: input.role,
        notes: input.notes,
        invitedByEmail: input.invitedByEmail,
        isActive: true,
      })
      .onConflictDoUpdate({
        target: adminAllowlist.email,
        set: {
          role: input.role,
          notes: input.notes,
          isActive: true,
          invitedByEmail: input.invitedByEmail,
        },
      })
      .returning();
    return entry;
  } catch (error) {
    throw sanitizeError('upsertAllowlistEntry failed', error);
  }
}

export async function removeAllowlistEntry(id: number) {
  try {
    const [updated] = await db
      .update(adminAllowlist)
      .set({ isActive: false })
      .where(eq(adminAllowlist.id, id))
      .returning();
    return updated ?? null;
  } catch (error) {
    throw sanitizeError('removeAllowlistEntry failed', error);
  }
}

export async function toggleUserActive(userId: number, isActive: boolean) {
  try {
    const [updated] = await db
      .update(users)
      .set({ isActive })
      .where(eq(users.id, userId))
      .returning();
    if (updated && !isActive) {
      await db
        .update(adminSessions)
        .set({ revokedAt: new Date() })
        .where(eq(adminSessions.userId, userId));
    }
    return updated ?? null;
  } catch (error) {
    throw sanitizeError('toggleUserActive failed', error);
  }
}

export async function revokeSessionByKey(sessionKey: string) {
  try {
    const [revoked] = await db
      .update(adminSessions)
      .set({ revokedAt: new Date() })
      .where(eq(adminSessions.sessionKey, sessionKey))
      .returning();
    return revoked ?? null;
  } catch (error) {
    throw sanitizeError('revokeSessionByKey failed', error);
  }
}

export async function getActiveSessionCount(): Promise<number> {
  try {
    const result = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(adminSessions)
      .where(
        sql`${adminSessions.revokedAt} IS NULL AND ${adminSessions.expiresAt} > NOW()`
      );
    return result[0]?.count ?? 0;
  } catch (error) {
    throw sanitizeError('getActiveSessionCount failed', error);
  }
}

export async function getDatabaseSchemaSummary() {
  try {
    const result = await db.execute(sql`
      SELECT
        t.table_name,
        c.column_name,
        c.data_type,
        c.is_nullable
      FROM information_schema.tables t
      JOIN information_schema.columns c
        ON t.table_name = c.table_name AND t.table_schema = c.table_schema
      WHERE t.table_schema = 'public' AND t.table_type = 'BASE TABLE'
      ORDER BY t.table_name, c.ordinal_position;
    `);
    const grouped = new Map<
      string,
      Array<{ columnName: string; dataType: string; isNullable: string }>
    >();
    for (const row of result.rows as Array<{
      table_name: string;
      column_name: string;
      data_type: string;
      is_nullable: string;
    }>) {
      const list = grouped.get(row.table_name) ?? [];
      list.push({
        columnName: row.column_name,
        dataType: row.data_type,
        isNullable: row.is_nullable,
      });
      grouped.set(row.table_name, list);
    }

    const rowCounts: Record<string, number> = {};
    const tableNames = ['users', 'admin_allowlist', 'admin_sessions', 'company_settings', 'sprint_phases', 'audit_logs', 'assistant_messages'];
    const [u] = await db.select({ c: sql<number>`count(*)::int` }).from(users);
    const [a] = await db.select({ c: sql<number>`count(*)::int` }).from(adminAllowlist);
    const [s] = await db.select({ c: sql<number>`count(*)::int` }).from(adminSessions).where(isNull(adminSessions.revokedAt));
    const [cs] = await db.select({ c: sql<number>`count(*)::int` }).from(companySettings);
    const [sp] = await db.select({ c: sql<number>`count(*)::int` }).from(sprintPhases);
    const [al] = await db.select({ c: sql<number>`count(*)::int` }).from(auditLogs);
    const [am] = await db.select({ c: sql<number>`count(*)::int` }).from(assistantMessages);

    rowCounts['users'] = u?.c ?? 0;
    rowCounts['admin_allowlist'] = a?.c ?? 0;
    rowCounts['admin_sessions'] = s?.c ?? 0;
    rowCounts['company_settings'] = cs?.c ?? 0;
    rowCounts['sprint_phases'] = sp?.c ?? 0;
    rowCounts['audit_logs'] = al?.c ?? 0;
    rowCounts['assistant_messages'] = am?.c ?? 0;

    return Array.from(grouped.entries())
      .filter(([name]) => tableNames.includes(name) || true)
      .map(([tableName, columns]) => ({
        tableName,
        columnCount: columns.length,
        rowCount: rowCounts[tableName] ?? 0,
        columns,
      }));
  } catch (error) {
    throw sanitizeError('getDatabaseSchemaSummary failed', error);
  }
}

export async function getAssistantHistory(userId: number, limit = 40) {
  try {
    const rows = await db
      .select()
      .from(assistantMessages)
      .where(eq(assistantMessages.userId, userId))
      .orderBy(desc(assistantMessages.createdAt))
      .limit(limit);
    return rows.reverse();
  } catch (error) {
    throw sanitizeError('getAssistantHistory failed', error);
  }
}

export async function saveAssistantMessage(
  userId: number,
  role: 'user' | 'assistant',
  content: string
) {
  try {
    const [row] = await db
      .insert(assistantMessages)
      .values({ userId, role, content })
      .returning();
    return row;
  } catch (error) {
    throw sanitizeError('saveAssistantMessage failed', error);
  }
}

export async function clearAssistantHistory(userId: number) {
  try {
    await db
      .delete(assistantMessages)
      .where(eq(assistantMessages.userId, userId));
  } catch (error) {
    throw sanitizeError('clearAssistantHistory failed', error);
  }
}
