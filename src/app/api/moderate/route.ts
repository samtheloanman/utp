import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/supabaseAuth/requireUser';
import { createUserScopedClient } from '@/lib/supabaseAuth/userClient';
import { UUID_RE, readJsonBody, rpcErrorResponse } from '@/lib/api/social';

/** GET /api/moderate — the review queue. The database refuses anyone who is not a moderator. */
export async function GET(req: NextRequest) {
  const auth = await requireUser(req);
  if ('error' in auth) return auth.error;
  const { data, error } = await createUserScopedClient(auth.accessToken).rpc('moderation_queue');
  if (error) return rpcErrorResponse(error, 'moderation_queue');
  return NextResponse.json(data);
}

/** POST /api/moderate { targetType, targetId, approve } — approve or reject one queued item. */
export async function POST(req: NextRequest) {
  const auth = await requireUser(req);
  if ('error' in auth) return auth.error;

  const body = await readJsonBody(req);
  const targetType = body?.targetType;
  const targetId = typeof body?.targetId === 'string' ? body.targetId.trim() : '';
  if (targetType !== 'proposal' && targetType !== 'comment') {
    return NextResponse.json({ message: 'targetType must be proposal or comment' }, { status: 400 });
  }
  if (!UUID_RE.test(targetId) || typeof body?.approve !== 'boolean') {
    return NextResponse.json({ message: 'targetId and approve are required' }, { status: 400 });
  }

  const { data, error } = await createUserScopedClient(auth.accessToken).rpc('moderate_content', {
    p_target_type: targetType,
    p_target_id: targetId,
    p_approve: body.approve,
  });
  if (error) return rpcErrorResponse(error, 'moderate_content');
  return NextResponse.json(data);
}
