import { describe, expect, it } from 'vitest';
import { NEWS_SOURCES, type EditorialLens } from '@/lib/news/sources';
import type { NewsItem } from '@/lib/news/rss';
import { buildCoverage } from './coverage';
import { decodeCursor, encodeCursor, parseLimit, takePage } from './cursor';
import { canonicalUrl, matchTopic, toStoryRows } from './ingest';

const ID = '550e8400-e29b-41d4-a716-446655440000';
const outlets = (lens: EditorialLens, n: number) =>
  NEWS_SOURCES.filter((s) => s.editorialLens === lens)
    .slice(0, n)
    .map((s) => ({ source_id: s.id, url: `https://example.org/${s.id}`, title: 'Title', raw_excerpt: `Words of ${s.name}` }));

describe('buildCoverage', () => {
  it('counts each outlet once, by lens, with its own words and owner type', () => {
    const [left] = outlets('left_independent', 1);
    const coverage = buildCoverage([left, { ...left, url: 'https://example.org/second' }, ...outlets('libertarian', 1)]);
    expect(coverage.totalSources).toBe(2);
    expect(coverage.countsByLens).toEqual({ left: 1, center: 0, right: 0, independent: 1 });
    expect(coverage.rawExcerptsByLens.left).toEqual([
      { outlet: NEWS_SOURCES.find((s) => s.id === left.source_id)!.name, url: left.url, excerpt: left.raw_excerpt },
    ]);
    expect(coverage.outletsByLens.left[0]).toMatchObject({ url: left.url, lens: 'left_independent' });
    expect(coverage.outletsByLens.left[0].domain).toMatch(/^[a-z0-9.-]+\.[a-z]+$/);
  });

  it('ignores outlets that are not in the registry', () => {
    const row = { source_id: 'unknown', url: 'https://x.org', title: 't', raw_excerpt: '' };
    expect(buildCoverage([row]).totalSources).toBe(0);
  });

  it.each([
    ['two outlets are too few', outlets('left_independent', 2), false],
    ['three left, no right', outlets('left_independent', 3), true],
    ['three right, no left', outlets('right_independent', 3), true],
    ['both sides present', [...outlets('left_independent', 2), ...outlets('right_independent', 1)], false],
    ['neither side present', outlets('center_investigative', 3), false],
  ])('blindspot: %s', (_label, rows, expected) => {
    expect(buildCoverage(rows).isBlindspot).toBe(expected);
  });
});

describe('cursors', () => {
  it('keeps microseconds and rejects anything it did not write', () => {
    const cursor = { at: '2026-12-30T10:00:00.123456+00:00', id: ID };
    expect(decodeCursor(encodeCursor(cursor))).toEqual(cursor);
    for (const bad of ['', '%%%', 'abc', encodeCursor({ at: 'now()', id: ID }), encodeCursor({ at: cursor.at, id: '1' })]) {
      expect(decodeCursor(bad)).toBeNull();
    }
  });

  it('returns a next cursor only when another row exists', () => {
    const of = (id: string) => ({ at: '2026-12-30T10:00:00+00:00', id });
    expect(takePage([ID, 'b'], 1, of)).toEqual({ page: [ID], nextCursor: encodeCursor(of(ID)) });
    expect(takePage([ID], 1, of).nextCursor).toBeNull();
    expect(takePage([], 1, of)).toEqual({ page: [], nextCursor: null });
  });

  it('accepts only whole page sizes in range', () => {
    expect(parseLimit(null, 20, 50)).toBe(20);
    expect(parseLimit('50', 20, 50)).toBe(50);
    for (const bad of ['0', '51', '1.5', 'x', '']) expect(parseLimit(bad, 20, 50)).toBeNull();
  });
});

describe('ingest', () => {
  it('gives one URL for tracking links, fragments and trailing slashes, and keeps real parameters', () => {
    expect(canonicalUrl('https://Example.org/a/?utm_source=x&fbclid=1#top')).toBe('https://example.org/a');
    expect(canonicalUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    expect(canonicalUrl('javascript:alert(1)')).toBeNull();
  });

  // Live headlines from 2026-12-30 that a plain keyword match filed under the wrong topic.
  it.each([
    ['Hormuz LIVE: Tankers Catch Fire Near Strait, Iran Sounds Alarm Over Sea Mines', 'maritime naval strait', 'Global'],
    ['How BAAJA Weakens State and Tribal Water Protection Powers', 'federal water jobs', 'US'],
    ['Kyiv Region Faces Over 21 Hours Without Power', 'power grid electricity', 'Ukraine'],
    ['Seven of Kyiv’s 10 districts left without power', 'electricity grid', 'Ukraine'],
    ['Russian Government Warns It Won’t Issue Fixed-Rate Bonds', 'budget debt deficit', 'Russia'],
    ['How China hawk Mike Waltz’s new role as Trump mouthpiece is set to clip his wings', 'China Beijing', 'China'],
  ])('leaves "%s" without a topic', (title, excerpt, outletRegion) => {
    expect(matchTopic(title, excerpt, outletRegion)).toBeNull();
  });

  it('files a clear match under its topic', () => {
    expect(matchTopic('Data center boom strains the grid', 'FERC weighs new transmission rules.', 'US')).toBe(
      'usa-grid-datacenter-tariffs',
    );
    expect(matchTopic('Taiwan tracks naval drills', 'Vessels crossed the strait.', 'China')).toBe(
      'china-taiwan-strait-maritime-stability',
    );
  });

  it('drops items without a date, a safe link or a known source', () => {
    const item: NewsItem = {
      id: '1', title: 'T', link: 'https://example.org/a', publishedAt: '2026-12-30T00:00:00.000Z', summary: 'Own words.',
      sourceId: 'propublica', sourceName: 'ProPublica', tier: 'nonprofit_investigative', region: 'US',
    };
    const rows = toStoryRows([
      item,
      { ...item, publishedAt: new Date(0).toISOString() },
      { ...item, link: 'data:text/html,x' },
      { ...item, sourceId: 'unknown' },
    ]);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ source_id: 'propublica', lens: 'center_investigative', raw_excerpt: 'Own words.' });
  });
});
