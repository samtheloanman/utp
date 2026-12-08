import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/supabaseAuth/requireUser';
import { createUserScopedClient } from '@/lib/supabaseAuth/userClient';
import { UUID_RE, readJsonBody, rpcErrorResponse } from '@/lib/api/social';

/** POST /api/issue/report { targetType: 'proposal' | 'comment', targetId, reason? } */
export async function POST(req: NextRequest) {
  const auth = await requireUser(req);
  if ('error' in auth) return auth.error;

  const body = await readJsonBody(req);
  const targetType = body?.targetType;
  const targetId = typeof body?.targetId === 'string' ? body.targetId.trim() : '';
  const reason = typeof body?.reason === 'string' ? body.reason.slice(0, 500) : '';
  if (targetType !== 'proposal' && targetType !== 'comment') {
    return NextResponse.json({ message: 'targetType must be proposal or comment' }, { status: 400 });
  }
  if (!UUID_RE.test(targetId)) {
    return NextResponse.json({ message: 'targetId must be a valid UUID' }, { status: 400 });
  }

  const { error } = await createUserScopedClient(auth.accessToken).rpc('report_content', {
    p_target_type: targetType,
    p_target_id: targetId,
    p_reason: reason,
  });
  if (error) return rpcErrorResponse(error, 'report_content');
  return NextResponse.json({ reported: true });
}
