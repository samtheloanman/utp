// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

const rpc = vi.hoisted(() => vi.fn());
const serviceRpc = vi.hoisted(() => vi.fn());
const fetchIndependentNews = vi.hoisted(() => vi.fn());
vi.mock('@/lib/supabase', () => ({
  supabase: {
    rpc: (name: string, args: unknown) => {
      const result = Promise.resolve(rpc(name, args));
      return Object.assign(result, { abortSignal: () => result });
    },
  },
}));
vi.mock('@supabase/supabase-js', () => ({ createClient: () => ({ rpc: serviceRpc }) }));
vi.mock('@/lib/news/rss', () => ({ fetchIndependentNews }));

import { GET as listGet } from './route';
import { GET as storyGet } from './[id]/route';
import { GET as ingestGet } from './ingest/route';
import { GET as hotGet } from '../topics/hot/route';
import { GET as commentsGet } from '../issue/comments/route';

const ID = '550e8400-e29b-41d4-a716-446655440000';
const ID2 = '660e8400-e29b-41d4-a716-446655440000';
const AT = '2026-12-30T10:00:00.123456+00:00';
const row = (over = {}) => ({
  id: ID, url: 'https://example.org/a', source_id: 'propublica', lens: 'center_investigative', title: 'T',
  raw_excerpt: 'Own words', thumbnail_url: null, topic_slug: 'topic-a', event_id: ID2, published_at: AT, updated_at: AT, comment_count: 2, ...over,
});
const get = (path: string) => new NextRequest(`http://localhost${path}`);

beforeEach(() => {
  vi.clearAllMocks();
  vi.unstubAllEnvs();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

describe('GET /api/stories', () => {
  it('returns stories with real coverage and a cursor that continues the list', async () => {
    rpc.mockImplementation((name: string) =>
      name === 'event_coverage'
        ? { data: [{ ...row(), source_id: 'the-lever', url: 'https://example.org/lever' }], error: null }
        : { data: [row(), row({ id: ID2 })], error: null },
    );
    const body = await (await listGet(get('/api/stories?limit=1'))).json();
    expect(body.stories).toHaveLength(1);
    expect(body.stories[0]).toMatchObject({ id: ID, commentCount: 2, totalSources: 2, countsByLens: { left: 1, center: 1 } });

    await listGet(get(`/api/stories?limit=1&cursor=${body.nextCursor}`));
    expect(rpc).toHaveBeenLastCalledWith('event_coverage', { p_event_ids: [ID2] });
    expect(rpc).toHaveBeenCalledWith('list_stories', expect.objectContaining({ p_before_at: AT, p_before_id: ID, p_limit: 2 }));
  });

  it('rejects bad input and reports a database failure as 503, uncached', async () => {
    for (const q of ['limit=0', 'limit=51', 'cursor=junk', 'topic=A%20B']) {
      expect((await listGet(get(`/api/stories?${q}`))).status).toBe(400);
    }
    expect(rpc).not.toHaveBeenCalled();
    rpc.mockReturnValue({ data: null, error: { code: '42P01', message: 'secret detail' } });
    const res = await listGet(get('/api/stories'));
    expect(res.status).toBe(503);
    expect(res.headers.get('cache-control')).toBeNull();
    expect(await res.text()).not.toContain('secret');
  });

  it('returns one story, 404 or 400 by id', async () => {
    const one = (id: string) => storyGet(get(`/api/stories/${id}`), { params: Promise.resolve({ id }) });
    expect((await one('nope')).status).toBe(400);
    rpc.mockReturnValue({ data: [], error: null });
    expect((await one(ID)).status).toBe(404);
    rpc.mockReturnValue({ data: [row({ event_id: null })], error: null });
    expect((await (await one(ID)).json()).story).toMatchObject({ id: ID, totalSources: 1, isBlindspot: false });
  });
});

describe('GET /api/stories/ingest', () => {
  const call = (auth?: string) =>
    ingestGet(new Request('http://localhost/api/stories/ingest', { headers: auth ? { authorization: auth } : {} }));

  it('fetches no feeds unless configured and called with the cron secret', async () => {
    vi.stubEnv('CRON_SECRET', '');
    expect((await call('Bearer x')).status).toBe(503);
    vi.stubEnv('CRON_SECRET', 'cron-test');
    vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'service-test');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://localhost');
    expect((await call()).status).toBe(401);
    expect((await call('Bearer wrong')).status).toBe(401);
    expect(fetchIndependentNews).not.toHaveBeenCalled();

    fetchIndependentNews.mockResolvedValue({ items: [], activeSourceCount: 3, failedSourceCount: 1 });
    const recent = [1, 2].map((n) => ({
      id: `story-${n}`, title: 'Ferry sinks near Lagos harbour', raw_excerpt: 'Rescuers searched the harbour.',
      published_at: new Date(Date.now() - (3 - n) * 60_000).toISOString(), event_id: null,
    }));
    serviceRpc.mockImplementation(async (name: string) => ({ data: name === 'recent_stories' ? recent : 2, error: null }));
    expect(await (await call('Bearer cron-test')).json()).toEqual({
      fetched: 0, written: 0, regrouped: 2, activeSourceCount: 3, failedSourceCount: 1,
    });
    expect(serviceRpc).toHaveBeenLastCalledWith('set_story_events', {
      p_rows: [{ id: 'story-1', event_id: 'story-1' }, { id: 'story-2', event_id: 'story-1' }],
    });
    serviceRpc.mockResolvedValue({ data: null, error: { code: 'XX000', message: 'x' } });
    expect((await call('Bearer cron-test')).status).toBe(500);
  });
});

describe('GET /api/topics/hot', () => {
  it('maps the window to hours and adds the slug of seeded topics', async () => {
    rpc.mockReturnValue({
      data: [{ id: 'c8010000-0000-4000-8000-000000000001', title: 'Grid', category: 'Energy', vote_count: 3, comment_count: 1 }],
      error: null,
    });
    const body = await (await hotGet(get('/api/topics/hot?window=7d'))).json();
    expect(rpc).toHaveBeenCalledWith('hot_topics', { p_hours: 168, p_limit: 5 });
    expect(body.topics[0]).toMatchObject({ slug: 'usa-grid-datacenter-tariffs', voteCount: 3, commentCount: 1 });
    expect((await hotGet(get('/api/topics/hot?window=1y'))).status).toBe(400);
  });
});

describe('GET /api/issue/comments', () => {
  it('needs exactly one thread and pages with a cursor', async () => {
    for (const q of ['', 'proposalId=x', `proposalId=${ID}&storyId=${ID}`, `parentId=${ID}`, `storyId=${ID}&cursor=junk`]) {
      expect((await commentsGet(get(`/api/issue/comments?${q}`))).status).toBe(400);
    }
    const comment = { id: ID, parent_id: null, body: 'b', created_at: AT, author_name: 'Member', reply_count: 1, is_mine: false };
    rpc.mockReturnValue({ data: [comment, { ...comment, id: ID2 }], error: null });
    const body = await (await commentsGet(get(`/api/issue/comments?storyId=${ID}&limit=1`))).json();
    expect(body.comments).toEqual([{ id: ID, parent_id: null, body: 'b', created_at: AT, author_name: 'Member', reply_count: 1 }]);
    await commentsGet(get(`/api/issue/comments?storyId=${ID}&limit=1&cursor=${body.nextCursor}`));
    expect(rpc).toHaveBeenLastCalledWith('list_comments', expect.objectContaining({ p_story_id: ID, p_after_at: AT, p_after_id: ID }));
  });
});
