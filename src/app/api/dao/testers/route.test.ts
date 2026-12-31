import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const mockRequireUser = vi.fn();
const mockRpc = vi.fn();
const mockMaybeSingle = vi.fn();
const mockEq = vi.fn(() => ({ maybeSingle: mockMaybeSingle }));
const mockSelect = vi.fn(() => ({ eq: mockEq }));
const mockFrom = vi.fn();

vi.mock('@/lib/supabaseAuth/requireUser', () => ({
  requireUser: (...args: unknown[]) => mockRequireUser(...args),
}));

vi.mock('@/lib/supabaseAuth/userClient', () => ({
  createUserScopedClient: () => ({
    rpc: (...args: unknown[]) => mockRpc(...args),
    from: (table: string) => {
      mockFrom(table);
      return { select: mockSelect };
    },
  }),
}));

vi.mock('@/lib/edgeGuard', () => ({
  guardRequest: vi.fn().mockResolvedValue(null),
}));

import { GET, PATCH, POST } from './route';

const USER_ID = '550e8400-e29b-41d4-a716-446655440000';
const TARGET_ID = '660e8400-e29b-41d4-a716-446655440001';
const VALID_WALLET = '0x70997970C51812dc3A010C7d01b50e0d17dc79C8';
const VALID_TX = `0x${'ab'.repeat(32)}`;

describe('/api/dao/testers', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 401 when unauthenticated on GET, POST, and PATCH', async () => {
    mockRequireUser.mockResolvedValue({
      error: Response.json({ message: 'Unauthorized' }, { status: 401 }),
    });

    const getRes = await GET(new NextRequest('http://localhost/api/dao/testers'));
    expect(getRes.status).toBe(401);

    const postRes = await POST(
      new NextRequest('http://localhost/api/dao/testers', {
        method: 'POST',
        body: JSON.stringify({ action: 'request' }),
      }),
    );
    expect(postRes.status).toBe(401);

    const patchRes = await PATCH(
      new NextRequest('http://localhost/api/dao/testers', {
        method: 'PATCH',
        body: JSON.stringify({ passTxHash: VALID_TX }),
      }),
    );
    expect(patchRes.status).toBe(401);
  });

  it('returns current user approval status and moderator flag on GET', async () => {
    mockRequireUser.mockResolvedValue({ user: { id: USER_ID }, accessToken: 'tok' });
    mockMaybeSingle.mockResolvedValue({
      data: { user_id: USER_ID, status: 'pending', wallet_address: VALID_WALLET },
      error: null,
    });
    mockRpc.mockResolvedValue({ data: false, error: null });

    const res = await GET(new NextRequest('http://localhost/api/dao/testers'));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.userId).toBe(USER_ID);
    expect(body.isModerator).toBe(false);
    expect(body.approval.status).toBe('pending');
  });

  it('returns 403 for non-moderator requesting GET ?scope=all', async () => {
    mockRequireUser.mockResolvedValue({ user: { id: USER_ID }, accessToken: 'tok' });
    mockRpc.mockResolvedValue({ data: null, error: { code: '42501', message: 'moderators only' } });

    const res = await GET(new NextRequest('http://localhost/api/dao/testers?scope=all'));
    expect(res.status).toBe(403);
  });

  it('returns tester list for moderator requesting GET ?scope=all', async () => {
    mockRequireUser.mockResolvedValue({ user: { id: USER_ID }, accessToken: 'tok' });
    mockRpc.mockResolvedValue({
      data: [{ user_id: TARGET_ID, status: 'pending', wallet_address: VALID_WALLET }],
      error: null,
    });

    const res = await GET(new NextRequest('http://localhost/api/dao/testers?scope=all'));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.testers).toHaveLength(1);
    expect(body.testers[0].user_id).toBe(TARGET_ID);
  });

  it('validates wallet address on POST action=request and rejects invalid address with 400', async () => {
    mockRequireUser.mockResolvedValue({ user: { id: USER_ID }, accessToken: 'tok' });

    const res = await POST(
      new NextRequest('http://localhost/api/dao/testers', {
        method: 'POST',
        body: JSON.stringify({ action: 'request', walletAddress: 'not-an-address' }),
      }),
    );
    expect(res.status).toBe(400);
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it('allows authenticated user to request alpha tester access', async () => {
    mockRequireUser.mockResolvedValue({ user: { id: USER_ID }, accessToken: 'tok' });
    mockRpc.mockResolvedValue({
      data: { user_id: USER_ID, status: 'pending', wallet_address: VALID_WALLET },
      error: null,
    });

    const res = await POST(
      new NextRequest('http://localhost/api/dao/testers', {
        method: 'POST',
        body: JSON.stringify({ action: 'request', walletAddress: VALID_WALLET, notes: 'Alpha tester' }),
      }),
    );
    expect(res.status).toBe(200);
    expect(mockRpc).toHaveBeenCalledWith('request_alpha_tester_access', {
      p_wallet_address: VALID_WALLET,
      p_notes: 'Alpha tester',
    });
  });

  it('returns 403 when non-moderator tries to approve or revoke a tester', async () => {
    mockRequireUser.mockResolvedValue({ user: { id: USER_ID }, accessToken: 'tok' });
    mockRpc.mockResolvedValue({ data: null, error: { code: '42501', message: 'moderators only' } });

    const res = await POST(
      new NextRequest('http://localhost/api/dao/testers', {
        method: 'POST',
        body: JSON.stringify({ action: 'approve', userId: TARGET_ID }),
      }),
    );
    expect(res.status).toBe(403);
  });

  it('returns 400 when approve/revoke is missing a valid UUID userId', async () => {
    mockRequireUser.mockResolvedValue({ user: { id: USER_ID }, accessToken: 'tok' });

    const res = await POST(
      new NextRequest('http://localhost/api/dao/testers', {
        method: 'POST',
        body: JSON.stringify({ action: 'approve', userId: 'bad-id' }),
      }),
    );
    expect(res.status).toBe(400);
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it('allows moderator to approve and revoke testers via RPC', async () => {
    mockRequireUser.mockResolvedValue({ user: { id: USER_ID }, accessToken: 'tok' });
    mockRpc.mockResolvedValue({
      data: { user_id: TARGET_ID, status: 'approved' },
      error: null,
    });

    const res = await POST(
      new NextRequest('http://localhost/api/dao/testers', {
        method: 'POST',
        body: JSON.stringify({ action: 'approve', userId: TARGET_ID, notes: 'Verified on call' }),
      }),
    );
    expect(res.status).toBe(200);
    expect(mockRpc).toHaveBeenCalledWith('set_alpha_tester_status', {
      p_user_id: TARGET_ID,
      p_status: 'approved',
      p_notes: 'Verified on call',
    });
  });

  it('records valid passTxHash via PATCH and rejects invalid hash with 400', async () => {
    mockRequireUser.mockResolvedValue({ user: { id: USER_ID }, accessToken: 'tok' });

    const bad = await PATCH(
      new NextRequest('http://localhost/api/dao/testers', {
        method: 'PATCH',
        body: JSON.stringify({ passTxHash: '0x123' }),
      }),
    );
    expect(bad.status).toBe(400);

    mockRpc.mockResolvedValue({
      data: { user_id: USER_ID, status: 'approved', pass_tx_hash: VALID_TX },
      error: null,
    });
    const ok = await PATCH(
      new NextRequest('http://localhost/api/dao/testers', {
        method: 'PATCH',
        body: JSON.stringify({ passTxHash: VALID_TX }),
      }),
    );
    expect(ok.status).toBe(200);
    expect(mockRpc).toHaveBeenCalledWith('record_alpha_tester_mint_tx', {
      p_tx_hash: VALID_TX,
    });
  });

  it('returns 409 when a wallet or transaction hash already belongs to another tester', async () => {
    mockRequireUser.mockResolvedValue({ user: { id: USER_ID }, accessToken: 'tok' });
    mockRpc.mockResolvedValue({ data: null, error: { code: '23505', message: 'duplicate key' } });
    const send = (method: string, body: unknown) =>
      new NextRequest('http://localhost/api/dao/testers', { method, body: JSON.stringify(body) });

    expect((await POST(send('POST', { action: 'approve', userId: TARGET_ID }))).status).toBe(409);
    expect((await POST(send('POST', { action: 'request', walletAddress: VALID_WALLET }))).status).toBe(409);
    expect((await PATCH(send('PATCH', { passTxHash: VALID_TX }))).status).toBe(409);
  });
});
