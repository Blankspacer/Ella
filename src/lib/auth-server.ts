import crypto from 'node:crypto';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { adminAuth } from './firebase-admin.ts';
import { db } from '../db/index.ts';
import {
  adminAllowlist,
  adminSessions,
  companySettings,
  users,
} from '../db/schema.ts';
import {
  DEFAULT_SUPER_ADMIN_EMAIL,
  ensureFoundationSeeded,
  getConfiguredBootstrapAdmins,
  logAuditEvent,
} from '../db/queries.ts';

const INITIAL_OWNER_EMAIL = DEFAULT_SUPER_ADMIN_EMAIL;
const ADMIN_ROLES = new Set(['super_admin', 'hr_admin', 'it_admin']);

export function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function generateSessionToken(): { rawToken: string; tokenHash: string; sessionKey: string } {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashSessionToken(rawToken);
  const sessionKey = `ses_${crypto.randomBytes(6).toString('hex')}`;
  return { rawToken, tokenHash, sessionKey };
}

export interface VerifiedAdminContext {
  decoded: DecodedIdToken;
  user: {
    id: number;
    uid: string;
    email: string;
    fullName: string;
    avatarUrl: string | null;
    role: string;
    isActive: boolean;
    lastLoginAt: Date | null;
  };
  session: {
    id: number;
    sessionKey: string;
    createdAt: Date;
    lastActivityAt: Date;
    expiresAt: Date;
    idleTimeoutMinutes: number;
  };
}

export async function verifyBearerToken(req: Request): Promise<DecodedIdToken | null> {
  const authHeader = req.headers.get('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return null;
  }

  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      return await adminAuth.verifyIdToken(token);
    } catch (error: unknown) {
      const code =
        typeof error === 'object' && error !== null && 'code' in error
          ? String((error as { code?: unknown }).code)
          : '';
      const message = error instanceof Error ? error.message : String(error);
      const isTransient =
        attempt === 0 &&
        (code === 'auth/internal-error' ||
          /ECONNRESET|ETIMEDOUT|EAI_AGAIN|fetch failed|certificate/i.test(message));
      if (isTransient) {
        await new Promise((resolve) => setTimeout(resolve, 400));
        continue;
      }
      console.error('Error verifying Firebase ID token:', code || 'unknown', message);
      return null;
    }
  }
  return null;
}

export async function resolveAndCreateAdminSession(
  decoded: DecodedIdToken,
  userAgent: string
): Promise<
  | { ok: true; sessionToken: string; context: Omit<VerifiedAdminContext, 'decoded'> }
  | { ok: false; status: number; error: string }
> {
  await ensureFoundationSeeded();

  const rawEmail = decoded.email?.trim().toLowerCase() ?? '';
  if (!rawEmail) {
    return {
      ok: false,
      status: 403,
      error: 'A verified Google email address is required to sign in.',
    };
  }
  if (decoded.email_verified !== true) {
    await logAuditEvent({
      actorEmail: rawEmail,
      actorRole: 'unverified',
      category: 'auth',
      action: 'Sign-in denied',
      outcome: 'denied',
      detail: 'Email address was not verified by the identity provider.',
    });
    return {
      ok: false,
      status: 403,
      error: 'Your email address must be verified by your SSO provider.',
    };
  }

  const configuredAdmins = getConfiguredBootstrapAdmins();
  const displayName =
    (typeof decoded.name === 'string' && decoded.name.trim()) ||
    rawEmail.split('@')[0] ||
    'Administrator';
  const avatarUrl = typeof decoded.picture === 'string' ? decoded.picture : null;

  // Check if user already exists
  const [existingUserByUid] = await db
    .select()
    .from(users)
    .where(eq(users.uid, decoded.uid));
  const [existingUserByEmail] = existingUserByUid
    ? [existingUserByUid]
    : await db.select().from(users).where(eq(users.email, rawEmail));

  let resolvedRole: string | null = null;

  if (existingUserByEmail) {
    if (!existingUserByEmail.isActive) {
      await logAuditEvent({
        actorEmail: rawEmail,
        actorRole: existingUserByEmail.role,
        category: 'auth',
        action: 'Deactivated admin blocked',
        outcome: 'denied',
        detail: 'Attempted sign-in from a deactivated administrator account.',
      });
      return {
        ok: false,
        status: 403,
        error: 'This administrator account has been deactivated.',
      };
    }
    if (ADMIN_ROLES.has(existingUserByEmail.role)) {
      resolvedRole = existingUserByEmail.role;
    }
  }

  // Check explicit allowlist if not already an active admin
  if (!resolvedRole) {
    const [allowEntry] = await db
      .select()
      .from(adminAllowlist)
      .where(and(eq(adminAllowlist.email, rawEmail), eq(adminAllowlist.isActive, true)));
    if (allowEntry && ADMIN_ROLES.has(allowEntry.role)) {
      resolvedRole = allowEntry.role;
    }
  }

  // Check configured SUPER_ADMIN_EMAIL env override
  if (!resolvedRole && configuredAdmins.length > 0 && configuredAdmins.includes(rawEmail)) {
    resolvedRole = 'super_admin';
  }

  // Initial owner bootstrap ONLY when no env override is set and no super_admin exists yet
  if (!resolvedRole && configuredAdmins.length === 0) {
    const [countRow] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(users)
      .where(eq(users.role, 'super_admin'));
    if ((countRow?.count ?? 0) === 0 && rawEmail === INITIAL_OWNER_EMAIL) {
      resolvedRole = 'super_admin';
    }
  }

  if (!resolvedRole) {
    await logAuditEvent({
      actorEmail: rawEmail,
      actorRole: 'unauthorized',
      category: 'auth',
      action: 'Unauthorized login blocked',
      outcome: 'denied',
      detail: 'Public Super Admin registration is disabled. Email is not authorized.',
    });
    return {
      ok: false,
      status: 403,
      error:
        'Access denied. This account is not authorized for the Super Admin Control Center, and public registration is disabled.',
    };
  }

  // Update existing matched user by id to avoid users_uid_unique conflicts; otherwise upsert by email
  const now = new Date();
  let userRow: typeof users.$inferSelect;
  if (existingUserByUid) {
    const [updated] = await db
      .update(users)
      .set({
        email: rawEmail,
        fullName: displayName,
        avatarUrl,
        role: resolvedRole,
        lastLoginAt: now,
      })
      .where(eq(users.id, existingUserByUid.id))
      .returning();
    userRow = updated;
  } else {
    const [upserted] = await db
      .insert(users)
      .values({
        uid: decoded.uid,
        email: rawEmail,
        fullName: displayName,
        avatarUrl,
        role: resolvedRole,
        isActive: true,
        lastLoginAt: now,
      })
      .onConflictDoUpdate({
        target: users.email,
        set: {
          uid: decoded.uid,
          fullName: displayName,
          avatarUrl,
          role: resolvedRole,
          lastLoginAt: now,
        },
      })
      .returning();
    userRow = upserted;
  }

  // Keep owner allowlist visibility clean
  await db
    .insert(adminAllowlist)
    .values({
      email: rawEmail,
      role: resolvedRole,
      notes: 'Verified SSO administrator',
      invitedByEmail: configuredAdmins.includes(rawEmail) ? 'environment' : 'bootstrap',
      isActive: true,
    })
    .onConflictDoNothing({ target: adminAllowlist.email });

  // Load current session policy from company_settings
  const [settings] = await db
    .select({
      sessionTtlMinutes: companySettings.sessionTtlMinutes,
      idleTimeoutMinutes: companySettings.idleTimeoutMinutes,
    })
    .from(companySettings)
    .where(eq(companySettings.id, 1));

  const ttlMinutes = Math.max(15, Math.min(1440, settings?.sessionTtlMinutes ?? 480));
  const idleMinutes = Math.max(5, Math.min(240, settings?.idleTimeoutMinutes ?? 30));
  const expiresAt = new Date(now.getTime() + ttlMinutes * 60 * 1000);

  const { rawToken, tokenHash, sessionKey } = generateSessionToken();
  const safeUa = userAgent.slice(0, 220) || 'Unknown browser';

  const [sessionRow] = await db
    .insert(adminSessions)
    .values({
      sessionKey,
      tokenHash,
      userId: userRow.id,
      userAgent: safeUa,
      createdAt: now,
      lastActivityAt: now,
      expiresAt,
      idleTimeoutMinutes: idleMinutes,
    })
    .returning();

  await logAuditEvent({
    actorEmail: rawEmail,
    actorRole: resolvedRole,
    category: 'auth',
    action: 'Super Admin sign-in',
    outcome: 'success',
    detail: `Authenticated via Google SSO/OIDC (session ${sessionKey}, expires in ${ttlMinutes}m).`,
  });

  return {
    ok: true,
    sessionToken: rawToken,
    context: {
      user: {
        id: userRow.id,
        uid: userRow.uid,
        email: userRow.email,
        fullName: userRow.fullName,
        avatarUrl: userRow.avatarUrl,
        role: userRow.role,
        isActive: userRow.isActive,
        lastLoginAt: userRow.lastLoginAt,
      },
      session: {
        id: sessionRow.id,
        sessionKey: sessionRow.sessionKey,
        createdAt: sessionRow.createdAt,
        lastActivityAt: sessionRow.lastActivityAt,
        expiresAt: sessionRow.expiresAt,
        idleTimeoutMinutes: sessionRow.idleTimeoutMinutes,
      },
    },
  };
}

export async function requireAdminSession(
  req: Request,
  options?: { requireSuperAdmin?: boolean }
): Promise<
  | { ok: true; context: VerifiedAdminContext }
  | { ok: false; status: number; code: string; error: string }
> {
  const decoded = await verifyBearerToken(req);
  if (!decoded) {
    return {
      ok: false,
      status: 401,
      code: 'TOKEN_INVALID',
      error: 'Authentication token is missing or expired.',
    };
  }

  const rawSession = req.headers.get('x-ella-session')?.trim();
  if (!rawSession) {
    return {
      ok: false,
      status: 401,
      code: 'SESSION_MISSING',
      error: 'Active Control Center session is required. Please sign in again.',
    };
  }

  const tokenHash = hashSessionToken(rawSession);
  const rows = await db
    .select({
      sessionId: adminSessions.id,
      sessionKey: adminSessions.sessionKey,
      createdAt: adminSessions.createdAt,
      lastActivityAt: adminSessions.lastActivityAt,
      expiresAt: adminSessions.expiresAt,
      idleTimeoutMinutes: adminSessions.idleTimeoutMinutes,
      revokedAt: adminSessions.revokedAt,
      userId: users.id,
      uid: users.uid,
      email: users.email,
      fullName: users.fullName,
      avatarUrl: users.avatarUrl,
      role: users.role,
      isActive: users.isActive,
      lastLoginAt: users.lastLoginAt,
    })
    .from(adminSessions)
    .innerJoin(users, eq(adminSessions.userId, users.id))
    .where(and(eq(adminSessions.tokenHash, tokenHash), isNull(adminSessions.revokedAt)))
    .limit(1);

  const row = rows[0];
  if (!row) {
    return {
      ok: false,
      status: 401,
      code: 'SESSION_REVOKED',
      error: 'Your session is no longer active or was revoked.',
    };
  }

  if (row.uid !== decoded.uid) {
    return {
      ok: false,
      status: 401,
      code: 'SESSION_MISMATCH',
      error: 'Session identity does not match authenticated user.',
    };
  }

  if (!row.isActive || !ADMIN_ROLES.has(row.role)) {
    return {
      ok: false,
      status: 403,
      code: 'ACCESS_DENIED',
      error: 'Your account no longer has Control Center permissions.',
    };
  }

  if (options?.requireSuperAdmin && row.role !== 'super_admin') {
    return {
      ok: false,
      status: 403,
      code: 'SUPER_ADMIN_REQUIRED',
      error: 'Only a Super Admin can perform this action.',
    };
  }

  const now = new Date();
  if (now.getTime() >= row.expiresAt.getTime()) {
    await db
      .update(adminSessions)
      .set({ revokedAt: now })
      .where(eq(adminSessions.id, row.sessionId));
    await logAuditEvent({
      actorEmail: row.email,
      actorRole: row.role,
      category: 'auth',
      action: 'Session expired',
      outcome: 'warning',
      detail: `Absolute lifetime expired for session ${row.sessionKey}.`,
    });
    return {
      ok: false,
      status: 401,
      code: 'SESSION_EXPIRED',
      error: 'Your session has expired. Please sign in again.',
    };
  }

  const idleMs = row.idleTimeoutMinutes * 60 * 1000;
  if (now.getTime() - row.lastActivityAt.getTime() >= idleMs) {
    await db
      .update(adminSessions)
      .set({ revokedAt: now })
      .where(eq(adminSessions.id, row.sessionId));
    await logAuditEvent({
      actorEmail: row.email,
      actorRole: row.role,
      category: 'auth',
      action: 'Session idle timeout',
      outcome: 'warning',
      detail: `Idle timeout (${row.idleTimeoutMinutes}m) reached for session ${row.sessionKey}.`,
    });
    return {
      ok: false,
      status: 401,
      code: 'SESSION_IDLE_TIMEOUT',
      error: 'Your session timed out due to inactivity. Please sign in again.',
    };
  }

  // Sliding activity update (at most once per 30 seconds to minimize writes)
  if (now.getTime() - row.lastActivityAt.getTime() > 30_000) {
    await db
      .update(adminSessions)
      .set({ lastActivityAt: now })
      .where(eq(adminSessions.id, row.sessionId));
  }

  return {
    ok: true,
    context: {
      decoded,
      user: {
        id: row.userId,
        uid: row.uid,
        email: row.email,
        fullName: row.fullName,
        avatarUrl: row.avatarUrl,
        role: row.role,
        isActive: row.isActive,
        lastLoginAt: row.lastLoginAt,
      },
      session: {
        id: row.sessionId,
        sessionKey: row.sessionKey,
        createdAt: row.createdAt,
        lastActivityAt: row.lastActivityAt,
        expiresAt: row.expiresAt,
        idleTimeoutMinutes: row.idleTimeoutMinutes,
      },
    },
  };
}
