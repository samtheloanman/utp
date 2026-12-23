import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest, NextResponse } from 'next/server';

const mockRequireUser = vi.fn();
const mockRpc = vi.fn();
const mockCreateUserScopedClient = vi.fn((token?: string) => {
  void token;
  return { rpc: mockRpc };
});

vi.mock('@/lib/supabaseAuth/requireUser', () => ({
  requireUser: (...args: unknown[]) => mockRequireUser(...args),
}));

vi.mock('@/lib/supabaseAuth/userClient', () => ({
  createUserScopedClient: (token: string) => mockCreateUserScopedClient(token),
}));

import { GET, POST } from './route';

const VALID_UUID = '11111111-1111-4111-8111-111111111111';

function makeGetReq() {
  return new NextRequest('https://utp.test/api/moderate', { method: 'GET' });
}

function makePostReq(body: unknown) {
  return new NextRequest('https://utp.test/api/moderate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('/api/moderate', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('GET', () => {
    it('returns 401 when unauthenticated', async () => {
      mockRequireUser.mockResolvedValueOnce({
        error: NextResponse.json({ message: 'Unauthorized' }, { status: 401 }),
      });

      const res = await GET(makeGetReq());
      expect(res.status).toBe(401);
      expect(mockRpc).not.toHaveBeenCalled();
    });

    it('returns 403 when authenticated user is not a moderator', async () => {
      mockRequireUser.mockResolvedValueOnce({ user: { id: 'u1' }, accessToken: 'tok' });
      mockRpc.mockResolvedValueOnce({ data: null, error: { code: '42501', message: 'forbidden' } });

      const res = await GET(makeGetReq());
      expect(res.status).toBe(403);
      expect(mockCreateUserScopedClient).toHaveBeenCalledWith('tok');
      expect(mockRpc).toHaveBeenCalledWith('moderation_queue');
    });

    it('returns 200 with moderation queue for moderators', async () => {
      const queue = [{ id: VALID_UUID, target_type: 'proposal', title: 'Test' }];
      mockRequireUser.mockResolvedValueOnce({ user: { id: 'mod1' }, accessToken: 'mod-tok' });
      mockRpc.mockResolvedValueOnce({ data: queue, error: null });

      const res = await GET(makeGetReq());
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual(queue);
    });
  });

  describe('POST', () => {
    it('returns 401 when unauthenticated', async () => {
      mockRequireUser.mockResolvedValueOnce({
        error: NextResponse.json({ message: 'Unauthorized' }, { status: 401 }),
      });

      const res = await POST(makePostReq({ targetType: 'proposal', targetId: VALID_UUID, approve: true }));
      expect(res.status).toBe(401);
      expect(mockRpc).not.toHaveBeenCalled();
    });

    it('returns 400 on invalid targetType, targetId, or approve', async () => {
      mockRequireUser.mockResolvedValue({ user: { id: 'mod1' }, accessToken: 'mod-tok' });

      expect((await POST(makePostReq({ targetType: 'invalid', targetId: VALID_UUID, approve: true }))).status).toBe(400);
      expect((await POST(makePostReq({ targetType: 'proposal', targetId: 'not-a-uuid', approve: true }))).status).toBe(400);
      expect((await POST(makePostReq({ targetType: 'comment', targetId: VALID_UUID, approve: 'yes' }))).status).toBe(400);
      expect(mockRpc).not.toHaveBeenCalled();
    });

    it('returns 403 when authenticated user is not a moderator', async () => {
      mockRequireUser.mockResolvedValueOnce({ user: { id: 'u1' }, accessToken: 'tok' });
      mockRpc.mockResolvedValueOnce({ data: null, error: { code: '42501', message: 'forbidden' } });

      const res = await POST(makePostReq({ targetType: 'proposal', targetId: VALID_UUID, approve: true }));
      expect(res.status).toBe(403);
    });

    it('approves a queued item and returns 200', async () => {
      mockRequireUser.mockResolvedValueOnce({ user: { id: 'mod1' }, accessToken: 'mod-tok' });
      mockRpc.mockResolvedValueOnce({ data: { id: VALID_UUID, status: 'approved' }, error: null });

      const res = await POST(makePostReq({ targetType: 'proposal', targetId: VALID_UUID, approve: true }));
      expect(res.status).toBe(200);
      expect(mockCreateUserScopedClient).toHaveBeenCalledWith('mod-tok');
      expect(mockRpc).toHaveBeenCalledWith('moderate_content', {
        p_target_type: 'proposal',
        p_target_id: VALID_UUID,
        p_approve: true,
      });
      expect(await res.json()).toEqual({ id: VALID_UUID, status: 'approved' });
    });

    it('rejects a queued comment and returns 200', async () => {
      mockRequireUser.mockResolvedValueOnce({ user: { id: 'mod1' }, accessToken: 'mod-tok' });
      mockRpc.mockResolvedValueOnce({ data: { id: VALID_UUID, status: 'rejected' }, error: null });

      const res = await POST(makePostReq({ targetType: 'comment', targetId: VALID_UUID, approve: false }));
      expect(res.status).toBe(200);
      expect(mockRpc).toHaveBeenCalledWith('moderate_content', {
        p_target_type: 'comment',
        p_target_id: VALID_UUID,
        p_approve: false,
      });
      expect(await res.json()).toEqual({ id: VALID_UUID, status: 'rejected' });
    });
  });
});
