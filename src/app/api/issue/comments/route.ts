import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { requireUser } from '@/lib/supabaseAuth/requireUser';
import { createUserScopedClient } from '@/lib/supabaseAuth/userClient';
import { UUID_RE, readJsonBody, rpcErrorResponse } from '@/lib/api/social';

const MAX_BODY = 2000;

/** GET /api/issue/comments?proposalId= — public list of visible comments, oldest first. */
export async function GET(req: NextRequest) {
  const proposalId = new URL(req.url).searchParams.get('proposalId') ?? '';
  if (!UUID_RE.test(proposalId)) {
    return NextResponse.json({ comments: [], message: 'proposalId must be a valid UUID' }, { status: 400 });
  }
  const { data, error } = await supabase.rpc('list_proposal_comments', { p_proposal_id: proposalId });
  if (error) return rpcErrorResponse(error, 'list_proposal_comments');
  const comments = (data ?? []).map((c: { id: string; body: string; created_at: string; author_name: string }) => ({
    id: c.id,
    body: c.body,
    created_at: c.created_at,
    author_name: c.author_name,
  }));
  return NextResponse.json({ comments });
}

/** POST /api/issue/comments { proposalId, body } — adds a plain-text comment as the caller. */
export async function POST(req: NextRequest) {
  const auth = await requireUser(req);
  if ('error' in auth) return auth.error;

  const body = await readJsonBody(req);
  const proposalId = typeof body?.proposalId === 'string' ? body.proposalId.trim() : '';
  const text = typeof body?.body === 'string' ? body.body.trim() : '';
  if (!UUID_RE.test(proposalId)) {
    return NextResponse.json({ message: 'proposalId must be a valid UUID' }, { status: 400 });
  }
  if (text.length < 1 || text.length > MAX_BODY) {
    return NextResponse.json({ message: `Comment must be 1 to ${MAX_BODY} characters` }, { status: 400 });
  }

  const { data, error } = await createUserScopedClient(auth.accessToken).rpc('add_proposal_comment', {
    p_proposal_id: proposalId,
    p_body: text,
  });
  if (error) return rpcErrorResponse(error, 'add_proposal_comment');
  return NextResponse.json({ comment: data }, { status: 201 });
}
