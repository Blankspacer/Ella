export interface PublicSettings {
  companyName: string;
  assistantName: string;
  welcomeGreeting: string;
  ssoProvider: string;
  publicRegistrationEnabled: boolean;
  sessionTtlMinutes: number;
  idleTimeoutMinutes: number;
}

export interface FullCompanySettings extends PublicSettings {
  id: number;
  allowedDomain: string;
  environment: string;
  updatedByEmail: string | null;
  updatedAt: string;
}

export interface SprintPhase {
  id: number;
  dayNumber: number;
  dayTitle: string;
  phaseNumber: number;
  title: string;
  summary: string;
  deliverables: string[];
  expectedResult: string;
  status: 'completed' | 'in_progress' | 'planned';
  notes: string;
  updatedAt: string;
}

export interface AdminUser {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  avatarUrl: string | null;
  role: string;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface AllowlistEntry {
  id: number;
  email: string;
  role: string;
  notes: string;
  invitedByEmail: string;
  isActive: boolean;
  createdAt: string;
}

export interface AdminSessionRecord {
  id: number;
  sessionKey: string;
  userId: number;
  userEmail: string;
  userName: string;
  userRole: string;
  userAgent: string;
  createdAt: string;
  lastActivityAt: string;
  expiresAt: string;
  idleTimeoutMinutes: number;
  revokedAt: string | null;
}

export interface AuditLogEntry {
  id: number;
  actorEmail: string;
  actorRole: string;
  category: string;
  action: string;
  outcome: 'success' | 'denied' | 'warning';
  detail: string;
  createdAt: string;
}

export interface DatabaseTableSummary {
  tableName: string;
  columnCount: number;
  rowCount: number;
  columns: Array<{
    columnName: string;
    dataType: string;
    isNullable: string;
  }>;
}

export interface AssistantChatMessage {
  id: number;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
}

export interface ActiveSessionInfo {
  user: {
    id: number;
    email: string;
    fullName: string;
    avatarUrl: string | null;
    role: string;
    lastLoginAt: string | null;
  };
  session: {
    sessionKey: string;
    createdAt: string;
    lastActivityAt: string;
    expiresAt: string;
    idleTimeoutMinutes: number;
  };
}
