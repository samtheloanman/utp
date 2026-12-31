import { describe, expect, it, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const authState = vi.hoisted(() => ({
  mode: 'moderator' as 'unauth' | 'denied' | 'moderator',
  rpcCalls: [] as Array<{ fn: string; args?: Record<string, unknown> }>,
}));

vi.mock('@/lib/supabaseAuth/requireUser', () => ({
  requireUser: vi.fn(async () => {
    if (authState.mode === 'unauth') {
      const { NextResponse } = await import('next/server');
      return { error: NextResponse.json({ message: 'Authentication required' }, { status: 401 }) };
    }
    return { user: { id: '11111111-1111-4111-8111-111111111111' }, accessToken: 'tok' };
  }),
}));

vi.mock('@/lib/supabaseAuth/userClient', () => ({
  createUserScopedClient: () => ({
    rpc: vi.fn(async (fn: string, args?: Record<string, unknown>) => {
      authState.rpcCalls.push({ fn, args });
      if (authState.mode === 'denied') {
        return { data: null, error: { code: '42501', message: 'moderator required' } };
      }
      if (fn === 'editorial_review_queue') {
        return { data: { dossiers: [], articles: [] }, error: null };
      }
      if (fn === 'finalize_editorial_article') {
        return {
          data: { id: args?.p_article_id, slug: 'verified-grid-report', status: 'published' },
          error: null,
        };
      }
      return { data: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', error: null };
    }),
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({
            data: {
              id: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
              slug: 'verified-grid-report',
              title: 'Verified Grid Report',
              subtitle: 'Subtitle',
              final_summary: 'Summary of primary filings across independent desks.',
              final_body:
                'Full human-edited article body exceeding one hundred and twenty characters with verified citations from multiple independent outlets across the spectrum.',
              key_takeaways: ['Takeaway 1'],
              cited_sources: [{ name: 'ProPublica', url: 'https://www.propublica.org/a' }],
              correlated_solutions: [],
              status: 'published',
              license: 'CC-BY-4.0',
              published_at: '2026-12-26T18:00:00.000Z',
              approved_at: '2026-12-26T18:00:00.000Z',
              human_editor_id: '11111111-1111-4111-8111-111111111111',
            },
            error: null,
          }),
        }),
      }),
    }),
  }),
}));

import { GET, POST } from './route';
import { POST as syndicatePost } from './syndicate/route';

describe('/api/news/editorial & /api/news/editorial/syndicate human gate routes', () => {
  beforeEach(() => {
    authState.mode = 'moderator';
    authState.rpcCalls = [];
  });

  it('returns 401 when unauthenticated and 403 when non-moderator queries the editorial desk', async () => {
    authState.mode = 'unauth';
    const r1 = await GET(new NextRequest('http://localhost:3011/api/news/editorial'));
    expect(r1.status).toBe(401);

    authState.mode = 'denied';
    const r2 = await GET(new NextRequest('http://localhost:3011/api/news/editorial'));
    expect(r2.status).toBe(403);
  });

  it('Validates human body >= 120 chars on finalize and records syndication packet exports for moderators', async () => {
    const tooShort = await POST(
      new NextRequest('http://localhost:3011/api/news/editorial', {
        method: 'POST',
        body: JSON.stringify({
          action: 'finalize',
          articleId: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
          finalBody: 'Short stub.',
        }),
      }),
    );
    expect(tooShort.status).toBe(400);

    const okFinalize = await POST(
      new NextRequest('http://localhost:3011/api/news/editorial', {
        method: 'POST',
        body: JSON.stringify({
          action: 'finalize',
          articleId: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
          finalBody:
            'Human-written and verified synthesis citing state utility dockets, FERC reliability auctions, and cross-spectrum independent reporting with full source links.',
        }),
      }),
    );
    expect(okFinalize.status).toBe(200);
    expect(authState.rpcCalls.some((c) => c.fn === 'finalize_editorial_article')).toBe(true);

    const packetRes = await syndicatePost(
      new NextRequest('http://localhost:3011/api/news/editorial/syndicate', {
        method: 'POST',
        body: JSON.stringify({
          articleId: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
          channel: 'press_packet',
        }),
      }),
    );
    expect(packetRes.status).toBe(200);
    const body = await packetRes.json();
    expect(body.packets.substackGhostHtml).toContain('Creative Commons CC-BY-4.0');
  });
});
