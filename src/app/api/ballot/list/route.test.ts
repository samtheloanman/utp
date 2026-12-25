import { afterEach, describe, expect, it, vi } from 'vitest';

const filters: Array<[string, string, string]> = [];
let mockError: { message: string; code?: string } | null = null;
import { NextRequest } from 'next/server';

const proposals = [{
  id: 'p1', title: 'T', description: null, category: 'AI', created_at: '', closes_at: null,
  civic_proposal_options: [{ id: 'o1', option_key: 'a', option_text: 'A', vote_count: 3 }],
}];
const cohorts = [
  { proposal_id: 'p1', option_id: 'o1', cohort: 'global', vote_count: 2 },
  { proposal_id: 'p1', option_id: 'o1', cohort: 'in_country', vote_count: 1 },
];

vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: (table: string) => {
      const result = mockError
        ? { data: null, error: mockError }
        : { data: table === 'civic_proposals' ? proposals : cohorts, error: null };
      const chain: Record<string, unknown> = {
        select: () => chain, order: () => chain,
        eq: (c: string, v: string) => { filters.push(['eq', c, v]); return chain; },
        neq: (c: string, v: string) => { filters.push(['neq', c, v]); return chain; },
        limit: async () => result, in: async () => result,
      };
      return chain;
    },
  },
}));

import { GET } from './route';

describe('GET /api/ballot/list', () => {
  afterEach(() => {
    mockError = null;
    vi.unstubAllEnvs();
  });

  it('totals each perspective from the cohort tallies', async () => {
    const body = await (await GET(new NextRequest('http://x/api/ballot/list'))).json();
    expect(body.ballots[0].cohort_totals).toEqual({ global: 2, in_country: 1, displaced_diaspora: 0 });
  });

  it('returns one non-draft ballot when asked by id', async () => {
    filters.length = 0;
    const id = '11111111-1111-4111-8111-111111111111';
    const res = await GET(new NextRequest(`http://x/api/ballot/list?id=${id}`));
    expect(res.status).toBe(200);
    expect(filters).toContainEqual(['eq', 'id', id]);
    expect(filters).toContainEqual(['neq', 'status', 'draft']);
    expect(filters).not.toContainEqual(['eq', 'status', 'active']);
  });

  it('rejects an id that is not a UUID', async () => {
    const res = await GET(new NextRequest('http://x/api/ballot/list?id=1%20or%201'));
    expect(res.status).toBe(400);
  });

  it('falls back to seeded key-issue priority ballots when live Supabase env is absent and placeholder fetch fails', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', '');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', '');
    mockError = { message: 'TypeError: fetch failed' };

    const listRes = await GET(new NextRequest('http://x/api/ballot/list'));
    expect(listRes.status).toBe(200);
    const listBody = await listRes.json();
    expect(listBody.ballots.length).toBeGreaterThanOrEqual(4);
    const titles = listBody.ballots.map((b: { title: string }) => b.title).join(' ');
    expect(titles).toMatch(/AI legislation/i);
    expect(titles).toMatch(/Bitcoin/i);
    expect(titles).toMatch(/single-subject/i);

    const targetId = listBody.ballots[0].id as string;
    const detailRes = await GET(new NextRequest(`http://x/api/ballot/list?id=${targetId}`));
    expect(detailRes.status).toBe(200);
    const detailBody = await detailRes.json();
    expect(detailBody.ballots).toHaveLength(1);
    expect(detailBody.ballots[0].id).toBe(targetId);

    const missingRes = await GET(
      new NextRequest('http://x/api/ballot/list?id=00000000-0000-4000-8000-999999999999'),
    );
    expect(missingRes.status).toBe(200);
    expect((await missingRes.json()).ballots).toEqual([]);

    const closedRes = await GET(new NextRequest('http://x/api/ballot/list?status=closed'));
    expect(closedRes.status).toBe(200);
    expect((await closedRes.json()).ballots).toEqual([]);
  });

  it('returns 500 rather than masking database errors when live Supabase env is configured', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://live-utp-project.supabase.co');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'live-anon-jwt-token');
    mockError = { message: 'connection timeout', code: '57014' };

    const res = await GET(new NextRequest('http://x/api/ballot/list'));
    expect(res.status).toBe(500);
  });
});
