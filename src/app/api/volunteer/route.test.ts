import { describe, expect, it, vi } from 'vitest';
import { GET, POST } from './route';

const mocks = vi.hoisted(() => ({
  guard: vi.fn(), insert: vi.fn(), auth: vi.fn(), rpc: vi.fn(), range: vi.fn(),
}));
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({ from: () => ({ insert: mocks.insert }) }),
}));
vi.mock('@/lib/edgeGuard', () => ({ guardRequest: mocks.guard }));
vi.mock('@/lib/supabaseAuth/requireUser', () => ({ requireUser: mocks.auth }));
vi.mock('@/lib/supabaseAuth/userClient', () => ({
  createUserScopedClient: () => ({
    rpc: mocks.rpc,
    from: () => ({ select: () => ({ order: () => ({ range: mocks.range }) }) }),
  }),
}));
const url = 'http://localhost/api/volunteer';
const signup = { email: 'teacher@example.org', track: 'School/College Clubs', school: 'West High' };
const submit = (body: unknown) => POST(new Request(url, { method: 'POST', body: JSON.stringify(body) }));

describe('volunteer intake', () => {
  it('stops bots and rate-limited callers before storing anything', async () => {
    mocks.guard.mockResolvedValueOnce(new Response(null, { status: 429 }));
    expect((await submit(signup)).status).toBe(429);
    expect(mocks.insert).not.toHaveBeenCalled();
  });
  it('rejects invalid email, unknown tracks and missing schools', async () => {
    for (const body of [null, {}, { ...signup, email: 'a' }, { ...signup, track: 'other' }, { ...signup, school: ' ' }]) {
      expect((await submit(body)).status).toBe(400);
    }
    expect(mocks.insert).not.toHaveBeenCalled();
  });
  it('only writes approved fields and reports storage errors', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', url);
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'test');
    mocks.insert.mockResolvedValueOnce({ error: null }).mockResolvedValueOnce({ error: { code: '42501' } })
      .mockResolvedValueOnce({ error: { code: '23505' } });
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect((await submit({ ...signup, id: 1 })).status).toBe(201);
    expect(mocks.insert).toHaveBeenCalledWith(signup);
    expect((await submit(signup)).status).toBe(503);
    expect((await submit(signup)).status).toBe(201);
    vi.unstubAllEnvs();
  });
  it('checks moderator access before returning any contacts', async () => {
    mocks.auth.mockResolvedValueOnce({ error: new Response(null, { status: 401 }) }).mockResolvedValue({ accessToken: 'test' });
    mocks.rpc.mockResolvedValueOnce({ data: false }).mockResolvedValue({ data: true });
    const load = () => GET(new Request(url));
    expect((await load()).status).toBe(401);
    expect((await load()).status).toBe(403);
    expect(mocks.range).not.toHaveBeenCalled();
    mocks.range.mockResolvedValue({ data: [signup] });
    const result = await load();
    expect(result.headers.get('cache-control')).toContain('no-store');
    expect((await result.json()).items).toEqual([signup]);
  });
});
