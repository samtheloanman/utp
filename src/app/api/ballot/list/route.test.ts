import { describe, expect, it, vi } from 'vitest';

const filters: Array<[string, string, string]> = [];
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
      const result = { data: table === 'civic_proposals' ? proposals : cohorts, error: null };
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
});
