import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/supabaseAuth/requireUser';
import { createUserScopedClient } from '@/lib/supabaseAuth/userClient';
import { UUID_RE, readJsonBody, rpcErrorResponse } from '@/lib/api/social';
import { guardRequest } from '@/lib/edgeGuard';
import { normalizeWalletAddress } from '@/lib/dao/humanPassAttestation';

const TX_HASH_RE = /^0x[0-9a-fA-F]{64}$/;
const MAX_NOTES_LEN = 500;
const UNIQUE_VIOLATION = '23505';

/** Like rpcErrorResponse, but a wallet or transaction hash already in use is a 409. */
function testerErrorResponse(error: { code?: string; message?: string }, context: string): NextResponse {
  if (error.code === UNIQUE_VIOLATION) {
    return NextResponse.json({ message: 'That wallet or transaction is already linked to another tester' }, { status: 409 });
  }
  return rpcErrorResponse(error, context);
}

/**
 * GET /api/dao/testers
 * - Default: returns current authenticated user's own alpha tester row + moderator flag.
 * - `?scope=all`: moderator-only full list (DB enforces 42501 -> HTTP 403 for non-moderators).
 */
export async function GET(req: NextRequest) {
  const auth = await requireUser(req);
  if ('error' in auth) return auth.error;

  const db = createUserScopedClient(auth.accessToken);
  const scope = req.nextUrl.searchParams.get('scope');

  if (scope === 'all') {
    const { data, error } = await db.rpc('list_alpha_testers');
    if (error) return rpcErrorResponse(error, 'list_alpha_testers');
    return NextResponse.json({ testers: Array.isArray(data) ? data : [] });
  }

  const [approvalRes, modRes] = await Promise.all([
    db
      .from('alpha_tester_approvals')
      .select(
        'id, user_id, wallet_address, status, approved_at, revoked_at, nullifier_hash, attested_at, pass_tx_hash, notes, created_at, updated_at',
      )
      .eq('user_id', auth.user.id)
      .maybeSingle(),
    db.rpc('is_moderator'),
  ]);

  if (approvalRes.error) {
    return rpcErrorResponse(approvalRes.error, 'read_alpha_tester_approval');
  }

  return NextResponse.json({
    userId: auth.user.id,
    isModerator: Boolean(!modRes.error && modRes.data),
    approval: approvalRes.data ?? null,
  });
}

/**
 * POST /api/dao/testers
 * - `{ action: 'request', walletAddress?, notes? }`: authenticated self-request.
 * - `{ action: 'approve' | 'revoke', userId, notes? }`: moderator-only decision (403 for non-moderators).
 */
export async function POST(req: NextRequest) {
  const blocked = await guardRequest(req, 'propose');
  if (blocked) return blocked;

  const auth = await requireUser(req);
  if ('error' in auth) return auth.error;

  const body = await readJsonBody(req);
  if (!body) {
    return NextResponse.json({ message: 'Invalid request body' }, { status: 400 });
  }

  const action = body.action;
  const db = createUserScopedClient(auth.accessToken);

  if (action === 'request') {
    let wallet: string | null = null;
    if (body.walletAddress !== undefined && body.walletAddress !== null && body.walletAddress !== '') {
      const normalized = normalizeWalletAddress(body.walletAddress);
      if (!normalized) {
        return NextResponse.json({ message: 'Invalid EVM wallet address' }, { status: 400 });
      }
      wallet = normalized;
    }
    const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, MAX_NOTES_LEN) : '';
    const { data, error } = await db.rpc('request_alpha_tester_access', {
      p_wallet_address: wallet,
      p_notes: notes,
    });
    if (error) return testerErrorResponse(error, 'request_alpha_tester_access');
    return NextResponse.json({ approval: data });
  }

  if (action === 'approve' || action === 'revoke') {
    const userId = typeof body.userId === 'string' ? body.userId.trim() : '';
    if (!UUID_RE.test(userId)) {
      return NextResponse.json({ message: 'Valid userId UUID is required' }, { status: 400 });
    }
    const notes =
      typeof body.notes === 'string' ? body.notes.trim().slice(0, MAX_NOTES_LEN) : null;
    const { data, error } = await db.rpc('set_alpha_tester_status', {
      p_user_id: userId,
      p_status: action === 'approve' ? 'approved' : 'revoked',
      p_notes: notes,
    });
    if (error) return testerErrorResponse(error, 'set_alpha_tester_status');
    return NextResponse.json({ approval: data });
  }

  return NextResponse.json(
    { message: 'action must be request, approve, or revoke' },
    { status: 400 },
  );
}

/**
 * PATCH /api/dao/testers { passTxHash }
 * Records the submitted HumanPass.mint() transaction hash on the caller's attested approval.
 */
export async function PATCH(req: NextRequest) {
  const blocked = await guardRequest(req, 'vote');
  if (blocked) return blocked;

  const auth = await requireUser(req);
  if ('error' in auth) return auth.error;

  const body = await readJsonBody(req);
  const passTxHash = typeof body?.passTxHash === 'string' ? body.passTxHash.trim() : '';
  if (!TX_HASH_RE.test(passTxHash)) {
    return NextResponse.json({ message: 'Valid passTxHash is required' }, { status: 400 });
  }

  const db = createUserScopedClient(auth.accessToken);
  const { data, error } = await db.rpc('record_alpha_tester_mint_tx', {
    p_tx_hash: passTxHash,
  });
  if (error) return testerErrorResponse(error, 'record_alpha_tester_mint_tx');
  return NextResponse.json({ approval: data });
}
