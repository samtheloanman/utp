import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { requireUser } from '@/lib/supabaseAuth/requireUser';
import { createUserScopedClient } from '@/lib/supabaseAuth/userClient';
import { UUID_RE, readJsonBody, rpcErrorResponse } from '@/lib/api/social';
import { decodeCursor, parseLimit, takePage } from '@/lib/stories/cursor';
import type { CommentDto, CommentPage } from '@/lib/stories/types';

const MAX_BODY = 2000;
const MAX_PAGE = 200;

interface Thread {
  p_proposal_id: string | null;
  p_story_id: string | null;
  p_parent_id: string | null;
}

/** Reads which thread is meant: one proposal or one story, and optionally the comment being replied to. */
function parseThread(proposalId: unknown, storyId: unknown, parentId: unknown): Thread | null {
  const ids = [proposalId, storyId, parentId].map((v) => (v === undefined || v === null || v === '' ? null : v));
  if (!ids.every((v) => v === null || (typeof v === 'string' && UUID_RE.test(v)))) return null;
  const [p_proposal_id, p_story_id, p_parent_id] = ids as Array<string | null>;
  return (p_proposal_id === null) === (p_story_id === null) ? null : { p_proposal_id, p_story_id, p_parent_id };
}

const BAD_THREAD = 'Give one valid proposalId or storyId, and a valid parentId for replies';

/**
 * GET /api/issue/comments?proposalId=|storyId=[&parentId=][&cursor=][&limit=]
 * One page of visible comments, oldest first; with parentId, that comment's replies.
 */
export async function GET(req: NextRequest) {
  const params = new URL(req.url).searchParams;
  const thread = parseThread(params.get('proposalId'), params.get('storyId'), params.get('parentId'));
  if (!thread) return NextResponse.json({ comments: [], message: BAD_THREAD }, { status: 400 });
  const rawCursor = params.get('cursor');
  const cursor = rawCursor ? decodeCursor(rawCursor) : null;
  const limit = parseLimit(params.get('limit'), MAX_PAGE, MAX_PAGE);
  if ((rawCursor && !cursor) || limit === null) {
    return NextResponse.json({ comments: [], message: 'cursor or limit is not valid' }, { status: 400 });
  }

  const { data, error } = await supabase.rpc('list_comments', {
    ...thread,
    p_after_at: cursor?.at ?? null,
    p_after_id: cursor?.id ?? null,
    p_limit: limit + 1,
  });
  if (error) return rpcErrorResponse(error, 'list_comments');
  const { page, nextCursor } = takePage((data ?? []) as CommentDto[], limit, (c) => ({ at: c.created_at, id: c.id }));
  const comments = page.map(({ id, parent_id, body, created_at, author_name, reply_count }) => ({
    id,
    parent_id,
    body,
    created_at,
    author_name,
    reply_count,
  }));
  return NextResponse.json({ comments, nextCursor } satisfies CommentPage);
}

/** POST /api/issue/comments { proposalId | storyId, parentId?, body } — adds a plain-text comment as the caller. */
export async function POST(req: NextRequest) {
  const auth = await requireUser(req);
  if ('error' in auth) return auth.error;

  const body = await readJsonBody(req);
  const thread = parseThread(body?.proposalId, body?.storyId, body?.parentId);
  const text = typeof body?.body === 'string' ? body.body.trim() : '';
  if (!thread) return NextResponse.json({ message: BAD_THREAD }, { status: 400 });
  if (text.length < 1 || text.length > MAX_BODY) {
    return NextResponse.json({ message: `Comment must be 1 to ${MAX_BODY} characters` }, { status: 400 });
  }

  const { data, error } = await createUserScopedClient(auth.accessToken).rpc('add_comment', {
    ...thread,
    p_body: text,
  });
  if (error) return rpcErrorResponse(error, 'add_comment');
  return NextResponse.json({ comment: data }, { status: 201 });
}
