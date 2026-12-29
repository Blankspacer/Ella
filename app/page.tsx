import { LandingPortal } from '@/components/LandingPortal';
import { getPublicOverview } from '@/src/db/queries.ts';
import type { SprintPhase } from '@/src/lib/types';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  let settings = null;
  let phases: SprintPhase[] = [];
  let loadError: string | null = null;

  try {
    const overview = await getPublicOverview();
    settings = overview.settings;
    phases = overview.phases.map((p) => ({
      ...p,
      status: p.status as SprintPhase['status'],
      updatedAt: p.updatedAt.toISOString(),
    }));
  } catch (error) {
    console.error('HomePage failed to load overview:', error);
    loadError =
      'Unable to load live roadmap data from PostgreSQL right now. Please refresh in a moment.';
  }

  return <LandingPortal settings={settings} phases={phases} loadError={loadError} />;
}
