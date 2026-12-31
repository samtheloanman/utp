import { describe, expect, it, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const authState = vi.hoisted(() => ({
  mode: 'moderator' as 'unauth' | 'denied' | 'moderator',
  draftError: null as null | { code: string },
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
      if (authState.mode === 'denied' && fn !== 'is_moderator') {
        return { data: null, error: { code: '42501', message: 'moderator required' } };
      }
      if (fn === 'is_moderator') return { data: authState.mode === 'moderator', error: null };
      if (authState.draftError) return { data: null, error: authState.draftError };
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

const news = vi.hoisted(() => ({
  fetchIndependentNews: vi.fn(async () => ({
    items: [1, 2].map((n) => ({
      id: String(n),
      title: `Story number ${n}`,
      link: `https://example.org/${n}`,
      publishedAt: `2026-12-2${n}T00:00:00.000Z`,
      sourceId: 'propublica',
      sourceName: 'ProPublica',
      tier: 'nonprofit_investigative',
      region: 'US',
      summary: `Original excerpt ${n}.`,
      editorialLens: 'center_investigative',
    })),
    activeSourceCount: 1,
    failedSourceCount: 0,
  })),
}));
vi.mock('@/lib/news/rss', () => news);
const pushPostizDraft = vi.hoisted(() => vi.fn());
vi.mock('@/lib/news/syndication', async (load) => ({
  ...(await load<typeof import('@/lib/news/syndication')>()),
  pushPostizDraft,
}));

import { GET, POST } from './route';
import { POST as syndicatePost } from './syndicate/route';

describe('/api/news/editorial & /api/news/editorial/syndicate human gate routes', () => {
  beforeEach(() => {
    authState.mode = 'moderator';
    authState.rpcCalls = [];
    authState.draftError = null;
    vi.clearAllMocks();
  });

  const post = (body: unknown) =>
    POST(new NextRequest('http://localhost:3011/api/news/editorial', { method: 'POST', body: JSON.stringify(body) }));
  const DRAFT = {
    action: 'save_draft',
    slug: 'verified-grid-report',
    title: 'Verified Grid Report',
    finalSummary: 'Summary of primary filings across desks.',
  };

  it('refuses a non-moderator before fetching any feed', async () => {
    authState.mode = 'denied';
    const res = await post({ action: 'run_autoresearch' });
    expect(res.status).toBe(403);
    expect(news.fetchIndependentNews).not.toHaveBeenCalled();
  });

  it('logs one dossier per story, newest first, with raw excerpts and no score', async () => {
    const res = await post({ action: 'run_autoresearch' });
    expect(await res.json()).toMatchObject({ ok: true, loggedCount: 2 });
    const logged = authState.rpcCalls.filter((c) => c.fn === 'log_news_research_dossier').map((c) => c.args);
    expect(logged.map((a) => a?.p_headline)).toEqual(['Story number 2', 'Story number 1']);
    expect(logged[0]).toMatchObject({ p_executive_summary: 'ProPublica: “Original excerpt 2.”', p_takeaways: [] });
    expect(JSON.stringify(logged)).not.toMatch(/score/i);
  });

  it('skips stories an editor already picked up', async () => {
    authState.draftError = { code: '55000' };
    const res = await post({ action: 'run_autoresearch' });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ loggedCount: 0 });
  });

  it('returns 409 when the article is already published', async () => {
    authState.draftError = { code: '55000' };
    expect((await post(DRAFT)).status).toBe(409);
  });

  it.each([
    ['an unsafe link', { citedSources: [{ name: 'X', url: 'javascript:alert(1)' }] }],
    ['a non-list', { citedSources: 'https://example.org' }],
    ['too many items', { keyTakeaways: Array(51).fill('x') }],
    ['a non-text item', { keyTakeaways: [{}] }],
    ['an oversized object', { oppositeViewSummary: { x: 'y'.repeat(40_001) } }],
  ])('rejects a draft with %s and saves nothing', async (_label, extra) => {
    expect((await post({ ...DRAFT, ...extra })).status).toBe(400);
    expect(authState.rpcCalls.some((c) => c.fn === 'save_editorial_article_draft')).toBe(false);
  });

  it('accepts a well-formed draft and refuses an oversized request', async () => {
    const citedSources = [{ name: 'ProPublica', url: 'https://www.propublica.org/a' }];
    expect((await post({ ...DRAFT, citedSources })).status).toBe(200);
    expect(authState.rpcCalls.at(-1)?.args).toMatchObject({ p_cited_sources: citedSources });
    expect((await post({ ...DRAFT, finalBody: 'x'.repeat(200_001) })).status).toBe(413);
  });

  it('hides Postiz error details and validates integrationId', async () => {
    const syndicate = (integrationId: unknown) =>
      syndicatePost(
        new NextRequest('http://localhost:3011/api/news/editorial/syndicate', {
          method: 'POST',
          body: JSON.stringify({ articleId: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee', channel: 'postiz', integrationId }),
        }),
      );
    for (const bad of ['../admin', 'a b', '', 7]) expect((await syndicate(bad)).status).toBe(400);
    expect(pushPostizDraft).not.toHaveBeenCalled();

    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    pushPostizDraft.mockResolvedValue({ ok: false, error: 'connect ECONNREFUSED 10.0.0.5:4007' });
    const res = await syndicate('int-linkedin-1');
    expect(res.status).toBe(502);
    expect(await res.text()).not.toContain('10.0.0.5');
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
