import { describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const rpc = vi.fn();
let signedIn = true;
vi.mock('@/lib/supabaseAuth/requireUser', () => ({
  requireUser: async () =>
    signedIn ? { user: { id: 'u1' }, accessToken: 't' } : { error: Response.json({ message: 'Unauthorized' }, { status: 401 }) },
}));
vi.mock('@/lib/supabaseAuth/userClient', () => ({ createUserScopedClient: () => ({ rpc }) }));

import { POST } from './route';

const P = '11111111-1111-4111-8111-111111111111';
const post = (body: unknown) =>
  POST(new NextRequest('http://x/api/issue/upvote', { method: 'POST', body: JSON.stringify(body) }));

describe('POST /api/issue/upvote', () => {
  it('requires sign-in', async () => {
    signedIn = false;
    expect((await post({ proposalId: P })).status).toBe(401);
    signedIn = true;
  });

  it('rejects a bad id without calling the database', async () => {
    rpc.mockClear();
    expect((await post({ proposalId: 'nope' })).status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('returns the new state from the database function', async () => {
    rpc.mockResolvedValueOnce({ data: { upvoted: true, upvote_count: 4 }, error: null });
    const res = await post({ proposalId: P });
    expect(await res.json()).toEqual({ upvoted: true, upvote_count: 4 });
    expect(rpc).toHaveBeenCalledWith('toggle_proposal_upvote', { p_proposal_id: P });
  });

  it.each([['P0002', 404], ['54000', 429], ['XX000', 500]])('maps database code %s to %i', async (code, status) => {
    rpc.mockResolvedValueOnce({ data: null, error: { code } });
    expect((await post({ proposalId: P })).status).toBe(status);
  });
});
