import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull().unique(),
  fullName: text('full_name').notNull(),
  avatarUrl: text('avatar_url'),
  role: text('role').notNull().default('super_admin'),
  isActive: boolean('is_active').notNull().default(true),
  lastLoginAt: timestamp('last_login_at'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const adminAllowlist = pgTable('admin_allowlist', {
  id: serial('id').primaryKey(),
  email: text('email').notNull().unique(),
  role: text('role').notNull().default('hr_admin'),
  notes: text('notes').notNull().default(''),
  invitedByEmail: text('invited_by_email').notNull(),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const adminSessions = pgTable('admin_sessions', {
  id: serial('id').primaryKey(),
  sessionKey: text('session_key').notNull().unique(),
  tokenHash: text('token_hash').notNull().unique(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  userAgent: text('user_agent').notNull().default('Unknown browser'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  lastActivityAt: timestamp('last_activity_at').defaultNow().notNull(),
  expiresAt: timestamp('expires_at').notNull(),
  idleTimeoutMinutes: integer('idle_timeout_minutes').notNull().default(30),
  revokedAt: timestamp('revoked_at'),
});

export const companySettings = pgTable('company_settings', {
  id: integer('id').primaryKey(),
  companyName: text('company_name').notNull().default('ELLA Workplace'),
  assistantName: text('assistant_name').notNull().default('ELLA'),
  welcomeGreeting: text('welcome_greeting')
    .notNull()
    .default(
      'Welcome aboard. I am ELLA, your AI workplace assistant. I can walk you through our company foundation, policies, workstation setup, and onboarding plan.'
    ),
  allowedDomain: text('allowed_domain').notNull().default(''),
  sessionTtlMinutes: integer('session_ttl_minutes').notNull().default(480),
  idleTimeoutMinutes: integer('idle_timeout_minutes').notNull().default(30),
  ssoProvider: text('sso_provider').notNull().default('Google OIDC / Firebase Auth'),
  publicRegistrationEnabled: boolean('public_registration_enabled').notNull().default(false),
  environment: text('environment').notNull().default('development'),
  updatedByEmail: text('updated_by_email'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const sprintPhases = pgTable('sprint_phases', {
  id: serial('id').primaryKey(),
  dayNumber: integer('day_number').notNull(),
  dayTitle: text('day_title').notNull(),
  phaseNumber: integer('phase_number').notNull().unique(),
  title: text('title').notNull(),
  summary: text('summary').notNull(),
  deliverables: jsonb('deliverables').$type<string[]>().notNull(),
  expectedResult: text('expected_result').notNull(),
  status: text('status').notNull().default('planned'),
  notes: text('notes').notNull().default(''),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const auditLogs = pgTable('audit_logs', {
  id: serial('id').primaryKey(),
  actorEmail: text('actor_email').notNull(),
  actorRole: text('actor_role').notNull(),
  category: text('category').notNull(),
  action: text('action').notNull(),
  outcome: text('outcome').notNull().default('success'),
  detail: text('detail').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const assistantMessages = pgTable('assistant_messages', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  role: text('role').notNull(),
  content: text('content').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  sessions: many(adminSessions),
  messages: many(assistantMessages),
}));

export const adminSessionsRelations = relations(adminSessions, ({ one }) => ({
  user: one(users, {
    fields: [adminSessions.userId],
    references: [users.id],
  }),
}));

export const assistantMessagesRelations = relations(assistantMessages, ({ one }) => ({
  user: one(users, {
    fields: [assistantMessages.userId],
    references: [users.id],
  }),
}));
