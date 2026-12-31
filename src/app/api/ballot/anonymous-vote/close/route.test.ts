import { describe, it, expect, vi, beforeEach } from 'vitest';

const requireUser = vi.fn();
vi.mock('@/lib/supabaseAuth/requireUser', () => ({ requireUser }));

const userRpc = vi.fn();
vi.mock('@/lib/supabaseAuth/userClient', () => ({
  createUserScopedClient: vi.fn(() => ({ rpc: userRpc })),
}));

const serviceRpc = vi.fn();
const maybeSingle = vi.fn();
const createClient = vi.fn(() => ({
  rpc: serviceRpc,
  from: () => ({
    select: () => ({
      eq: () => ({ maybeSingle }),
    }),
  }),
}));
vi.mock('@supabase/supabase-js', () => ({ createClient }));

async function loadClose() {
  vi.resetModules();
  return (await import('./route')).POST;
}

describe('POST /api/ballot/anonymous-vote/close', () => {
  beforeEach(() => {
    vi.unstubAllEnvs();
    requireUser.mockReset();
    userRpc.mockReset();
    serviceRpc.mockReset();
    maybeSingle.mockReset();
    createClient.mockClear();
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-key');
    vi.stubEnv('CRON_SECRET', 'top-secret-cron');
  });

  it('allows an authenticated moderator to close a ballot and verifies salt is wiped', async () => {
    requireUser.mockResolvedValue({ user: { id: 'mod-1' }, accessToken: 'tok' });
    userRpc.mockResolvedValue({ data: true, error: null });
    serviceRpc.mockResolvedValue({
      data: { ballot_key: 'b-1', closed: true, salt_destroyed: true, destroyed_at: '2026-12-23T00:00:00Z' },
      error: null,
    });
    maybeSingle.mockResolvedValue({
      data: { ballot_key: 'b-1', salt_hex: null, destroyed_at: '2026-12-23T00:00:00Z' },
      error: null,
    });

    const POST = await loadClose();
    const res = await POST(
      new Request('http://localhost/api/ballot/anonymous-vote/close', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: 'Bearer tok' },
        body: JSON.stringify({ ballotKey: 'b-1' }),
      }) as never,
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      ballotKey: 'b-1',
      closed: true,
      saltDestroyed: true,
      destroyedAt: '2026-12-23T00:00:00Z',
    });
  });

  it('rejects authenticated non-moderators with 403', async () => {
    requireUser.mockResolvedValue({ user: { id: 'user-1' }, accessToken: 'tok' });
    userRpc.mockResolvedValue({ data: false, error: null });

    const POST = await loadClose();
    const res = await POST(
      new Request('http://localhost/api/ballot/anonymous-vote/close', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: 'Bearer tok' },
        body: JSON.stringify({ ballotKey: 'b-1' }),
      }) as never,
    );
    expect(res.status).toBe(403);
    expect(serviceRpc).not.toHaveBeenCalled();
  });
});
