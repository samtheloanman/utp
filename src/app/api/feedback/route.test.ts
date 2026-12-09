import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const rpc = vi.fn();
vi.mock('@/lib/supabaseAuth/requireUser', () => ({
  requireUser: vi.fn(async () => ({ error: Response.json({ message: 'Unauthorized' }, { status: 401 }) })),
}));
vi.mock('@/lib/supabaseAuth/userClient', () => ({ createUserScopedClient: vi.fn(() => ({ rpc })) }));
vi.mock('@supabase/supabase-js', () => ({ createClient: vi.fn(() => ({ rpc })) }));

import { POST, GET } from './route';

const post = (body: unknown) =>
  POST(new NextRequest('http://localhost/api/feedback', { method: 'POST', body: JSON.stringify(body) }));

describe('/api/feedback', () => {
  beforeEach(() => {
    rpc.mockReset();
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'http://supabase.test';
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon';
  });

  it('accepts signed-out feedback through the database function', async () => {
    rpc.mockResolvedValue({ error: null });
    const res = await post({ category: 'bug', message: 'Vote button broken', pageUrl: '/issue/1' });
    expect(res.status).toBe(200);
    expect(rpc).toHaveBeenCalledWith('submit_feedback', expect.objectContaining({ p_category: 'bug', p_message: 'Vote button broken' }));
  });

  it('pretends success for bots that fill the honeypot and stores nothing', async () => {
    const res = await post({ category: 'bug', message: 'spam spam', website: 'x' });
    expect(res.status).toBe(200);
    expect(rpc).not.toHaveBeenCalled();
  });

  it('rejects unknown types and too-short messages', async () => {
    expect((await post({ category: 'spam', message: 'hello' })).status).toBe(400);
    expect((await post({ category: 'bug', message: 'a' })).status).toBe(400);
  });

  it('maps the rate limit to 429', async () => {
    rpc.mockResolvedValue({ error: { code: '54000' } });
    expect((await post({ category: 'other', message: 'hello there' })).status).toBe(429);
  });

  it('requires sign-in to read the inbox', async () => {
    const res = await GET(new NextRequest('http://localhost/api/feedback'));
    expect(res.status).toBe(401);
  });
});
