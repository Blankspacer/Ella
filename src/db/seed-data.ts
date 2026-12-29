export interface SprintPhaseSeed {
  dayNumber: number;
  dayTitle: string;
  phaseNumber: number;
  title: string;
  summary: string;
  deliverables: string[];
  expectedResult: string;
  status: 'completed' | 'in_progress' | 'planned';
}

export const SPRINT_PHASES_SEED: SprintPhaseSeed[] = [
  {
    dayNumber: 1,
    dayTitle: 'Foundation and Super Admin Authentication',
    phaseNumber: 1,
    title: 'Project Foundation',
    summary:
      'Set up the Next.js, TypeScript, and Tailwind CSS architecture with managed PostgreSQL, Drizzle migrations, environment templates, and ELLA brand identity.',
    deliverables: [
      'Next.js, React, TypeScript, and Tailwind CSS workspace',
      'Managed PostgreSQL instance and Drizzle migration schema',
      'Development and production environment configuration',
      'UI design system, typography scale, and ELLA avatar identity',
      'Core landing portal and application directory structure',
    ],
    expectedResult: 'A working project foundation with the initial application interface.',
    status: 'completed',
  },
  {
    dayNumber: 1,
    dayTitle: 'Foundation and Super Admin Authentication',
    phaseNumber: 2,
    title: 'Super Admin Authentication',
    summary:
      'Protect the Super Admin Control Center with Google SSO/OIDC verification, database-backed session expiration, revocation, and disabled public registration.',
    deliverables: [
      'Dedicated Super Admin SSO/OIDC login page',
      'Cryptographic ID token verification on protected API routes',
      'Allowlist-based Super Admin bootstrap preventing public signup',
      'Server-side sessions with idle and absolute expiration',
      'Super Admin Control Center dashboard with audit logging',
    ],
    expectedResult: 'The platform owner can securely access the Super Admin Control Center.',
    status: 'completed',
  },
  {
    dayNumber: 2,
    dayTitle: 'Organization Setup and Role Access',
    phaseNumber: 3,
    title: 'Company Workspace Configuration',
    summary:
      'Enable HR leaders to configure departments, office locations, culture principles, and welcome branding for incoming cohorts.',
    deliverables: [
      'Department and team hierarchy management',
      'Location and hybrid schedule configuration',
      'Branded welcome packets and day-one messaging',
    ],
    expectedResult: 'Organizations can tailor ELLA to reflect their structure and values.',
    status: 'planned',
  },
  {
    dayNumber: 2,
    dayTitle: 'Organization Setup and Role Access',
    phaseNumber: 4,
    title: 'Role-Based Access Control',
    summary:
      'Extend access policies across HR Admin, IT Admin, Manager, and New Employee permissions with scoped visibility.',
    deliverables: [
      'Granular role assignment and audit controls',
      'Scoped route and query guards by department',
      'Manager approval queues for access requests',
    ],
    expectedResult: 'Each team member accesses only the onboarding tools relevant to their role.',
    status: 'planned',
  },
  {
    dayNumber: 3,
    dayTitle: 'Employee Directory and Invitations',
    phaseNumber: 5,
    title: 'Employee Invitations and Cohorts',
    summary:
      'Automate pre-boarding invites with start dates, role templates, assigned buddies, and SSO onboarding links.',
    deliverables: [
      'Bulk CSV and single-hire invitation flow',
      'Start-date cohort grouping and readiness tracking',
      'Pre-boarding welcome email templates',
    ],
    expectedResult: 'HR teams can invite new hires in seconds and track start-date readiness.',
    status: 'planned',
  },
  {
    dayNumber: 3,
    dayTitle: 'Employee Directory and Invitations',
    phaseNumber: 6,
    title: 'Colleague Discovery Directory',
    summary:
      'Help new hires explore teammates, reporting lines, shared interests, and recommended coffee-chat introductions.',
    deliverables: [
      'Searchable team directory and reporting map',
      'Smart peer introduction suggestions',
      'Profile cards with working hours and focus areas',
    ],
    expectedResult: 'New employees discover key collaborators during their first week.',
    status: 'planned',
  },
  {
    dayNumber: 4,
    dayTitle: 'Workstation and Tool Provisioning',
    phaseNumber: 7,
    title: 'Workstation Setup Wizard',
    summary:
      'Guide employees through hardware preferences, OS setup, security baseline checks, and local developer tooling.',
    deliverables: [
      'Interactive step-by-step device setup checklist',
      'Role-specific software bundles and installation guides',
      'Automated completion confirmation for IT teams',
    ],
    expectedResult: 'New hires configure their laptops independently with fewer IT tickets.',
    status: 'planned',
  },
  {
    dayNumber: 4,
    dayTitle: 'Workstation and Tool Provisioning',
    phaseNumber: 8,
    title: 'Access and Entitlement Requests',
    summary:
      'Centralize requests for SaaS tools, repositories, Slack channels, and hardware accessories with approval tracking.',
    deliverables: [
      'Catalog of approved workplace applications',
      'One-click request submission and approval tracking',
      'Fulfillment status visible to both employee and IT',
    ],
    expectedResult: 'Employees get the tools they need before day one wraps up.',
    status: 'planned',
  },
  {
    dayNumber: 5,
    dayTitle: 'Company Policies and Knowledge Base',
    phaseNumber: 9,
    title: 'Policy Library and Acknowledgments',
    summary:
      'Publish handbooks, security standards, benefits guides, and PTO policies with tracked employee sign-off.',
    deliverables: [
      'Versioned policy repository with category search',
      'Digital acknowledgment signatures with timestamps',
      'Compliance completion summary for HR leadership',
    ],
    expectedResult: 'Every new hire reads and acknowledges core policies transparently.',
    status: 'planned',
  },
  {
    dayNumber: 5,
    dayTitle: 'Company Policies and Knowledge Base',
    phaseNumber: 10,
    title: 'Grounded Knowledge Retrieval',
    summary:
      'Connect company policies and FAQ articles directly to ELLA so answers cite accurate internal documentation.',
    deliverables: [
      'Document ingestion and indexing pipeline',
      'Inline source citations inside ELLA responses',
      'Escalation routing when a question lacks coverage',
    ],
    expectedResult: 'ELLA answers workplace policy questions accurately with clear citations.',
    status: 'planned',
  },
  {
    dayNumber: 6,
    dayTitle: 'AI Onboarding Companion and Checklists',
    phaseNumber: 11,
    title: 'Personalized Onboarding Journeys',
    summary:
      'Generate day-1, week-1, and 30-60-90 day task plans tailored automatically to each employee role and department.',
    deliverables: [
      'Dynamic checklist templates by role and seniority',
      'Progress milestones and gentle due-date reminders',
      'Manager check-in prompts aligned to milestones',
    ],
    expectedResult: 'Employees follow a calm, structured path to full productivity.',
    status: 'planned',
  },
  {
    dayNumber: 6,
    dayTitle: 'AI Onboarding Companion and Checklists',
    phaseNumber: 12,
    title: 'Conversational ELLA Companion',
    summary:
      'Deliver persistent multi-turn conversations where ELLA summarizes policies, schedules intros, and answers daily questions.',
    deliverables: [
      'Persistent chat threads stored per employee',
      'Quick action cards for policy, IT, and buddy lookup',
      'Feedback ratings to continually improve answer quality',
    ],
    expectedResult: 'New hires have a responsive, always-available guide throughout onboarding.',
    status: 'planned',
  },
  {
    dayNumber: 7,
    dayTitle: 'Analytics, Feedback, and Notifications',
    phaseNumber: 13,
    title: 'Onboarding Health Analytics',
    summary:
      'Surface time-to-productivity trends, checklist completion rates, policy sign-offs, and common unanswered questions.',
    deliverables: [
      'Cohort completion and bottleneck visual reports',
      'Knowledge-gap insights from employee questions',
      'CSV export for leadership reviews',
    ],
    expectedResult: 'HR and IT gain clear visibility into onboarding friction points.',
    status: 'planned',
  },
  {
    dayNumber: 7,
    dayTitle: 'Analytics, Feedback, and Notifications',
    phaseNumber: 14,
    title: 'Pulse Surveys and Reminders',
    summary:
      'Schedule day-7, day-30, and day-90 feedback pulses with automated nudges for overdue tasks.',
    deliverables: [
      'Configurable pulse survey triggers',
      'In-app and email reminder preferences',
      'Sentiment summaries for onboarding owners',
    ],
    expectedResult: 'Teams spot onboarding issues early and continuously refine the journey.',
    status: 'planned',
  },
  {
    dayNumber: 8,
    dayTitle: 'Hardening and Full System Review',
    phaseNumber: 15,
    title: 'Security Hardening and Launch Review',
    summary:
      'Run end-to-end QA across authentication, permissions, migrations, integrations, performance, and accessibility before launch.',
    deliverables: [
      'End-to-end authentication and authorization verification',
      'Database backup, migration rollback, and load checks',
      'Accessibility audit and production launch sign-off',
    ],
    expectedResult: 'A reviewed, reliable ELLA platform ready for live employee onboarding.',
    status: 'planned',
  },
];
