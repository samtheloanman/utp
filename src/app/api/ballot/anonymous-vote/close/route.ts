import { NextRequest } from 'next/server';
import { handleCloseAnonymousBallot } from '@/lib/votes/anonymousOpinionServer';

export const runtime = 'nodejs';

/**
 * POST /api/ballot/anonymous-vote/close
 * Admin/cron/moderator hook that irreversibly destroys the per-ballot salt
 * when an opinion ballot closes while preserving separate aggregate tallies.
 */
export async function POST(req: NextRequest) {
  return handleCloseAnonymousBallot(req);
}
