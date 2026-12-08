import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/supabaseAuth/requireUser';
import { createUserScopedClient } from '@/lib/supabaseAuth/userClient';
import { UUID_RE, readJsonBody, rpcErrorResponse } from '@/lib/api/social';

/** POST /api/issue/upvote { proposalId } — toggles the caller's upvote on an issue. */
export async function POST(req: NextRequest) {
  const auth = await requireUser(req);
  if ('error' in auth) return auth.error;

  const body = await readJsonBody(req);
  const proposalId = typeof body?.proposalId === 'string' ? body.proposalId.trim() : '';
  if (!UUID_RE.test(proposalId)) {
    return NextResponse.json({ message: 'proposalId must be a valid UUID' }, { status: 400 });
  }

  const { data, error } = await createUserScopedClient(auth.accessToken).rpc('toggle_proposal_upvote', {
    p_proposal_id: proposalId,
  });
  if (error) return rpcErrorResponse(error, 'toggle_proposal_upvote');
  return NextResponse.json(data);
}
