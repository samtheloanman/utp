import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  NEWS_SOURCES,
  getIndependentSources,
  type EditorialLens,
  type NewsSource,
} from './sources';
import { fetchIndependentNews, parseFeedXml } from './rss';

const SAMPLE_RSS = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>Test Investigative Feed</title>
    <item>
      <title><![CDATA[Public Utilities Audit &amp; Ratepayer Report]]></title>
      <link>https://www.propublica.org/article/utilities-audit</link>
      <pubDate>Fri, 25 Dec 2026 15:00:00 GMT</pubDate>
      <description><![CDATA[<p>State filings under <b>AB-104</b> show $42M in unverified charges.</p>]]></description>
    </item>
    <item>
      <title>Unsafe Javascript Link</title>
      <link>javascript:alert(1)</link>
      <pubDate>Fri, 25 Dec 2026 14:00:00 GMT</pubDate>
    </item>
  </channel>
</rss>`;

const SAMPLE_YOUTUBE_ATOM = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns:media="http://search.yahoo.com/mrss/" xmlns="http://www.w3.org/2005/Atom">
  <title>Firstpost</title>
  <entry>
    <id>yt:video:abc123XYZ89</id>
    <yt:videoId>abc123XYZ89</yt:videoId>
    <yt:channelId>UCz8QaiQxApLq8sLNcszYyJw</yt:channelId>
    <title>BRICS Payment Corridor &amp; Semiconductor Trade Shifts | Vantage</title>
    <link rel="alternate" href="https://www.youtube.com/watch?v=abc123XYZ89"/>
    <published>2026-12-26T10:30:00+00:00</published>
    <media:group>
      <media:title>BRICS Payment Corridor</media:title>
      <media:description> Central bank settlement data from 2026 customs filings reveals bilateral trade realignment across South Asia. </media:description>
      <media:thumbnail url="https://i2.ytimg.com/vi/abc123XYZ89/hqdefault.jpg" width="480" height="360"/>
    </media:group>
  </entry>
</feed>`;

describe('Independent & YouTube Source Registry (AutoResearch baseline)', () => {
  it('consolidates >= 34 pure-independent/nonprofit outlets plus YouTube channels including Firstpost across all lenses', () => {
    const pureIndependent = getIndependentSources({ includePublicBroadcasters: false });
    expect(pureIndependent.length).toBeGreaterThanOrEqual(34);

    const firstpost = pureIndependent.find((s) => s.id === 'firstpost-yt');
    expect(firstpost).toBeDefined();
    expect(firstpost?.format).toBe('youtube');
    expect(firstpost?.feedUrl).toBe(
      'https://www.youtube.com/feeds/videos.xml?channel_id=UCz8QaiQxApLq8sLNcszYyJw',
    );

    const youtubeChannels = pureIndependent.filter((s) => s.format === 'youtube');
    expect(youtubeChannels.length).toBeGreaterThanOrEqual(6);

    const lenses = new Set<EditorialLens>(pureIndependent.map((s) => s.editorialLens));
    expect(lenses.has('left_independent')).toBe(true);
    expect(lenses.has('right_independent')).toBe(true);
    expect(lenses.has('libertarian')).toBe(true);
    expect(lenses.has('center_investigative')).toBe(true);
    expect(lenses.has('multipolar_global')).toBe(true);
    expect(lenses.has('cross_partisan_populist')).toBe(true);

    for (const src of NEWS_SOURCES) {
      expect(src.feedUrl.startsWith('https://')).toBe(true);
      expect(src.charterSummary.length).toBeGreaterThan(15);
    }
  });

  it('hides public_state_funded broadcasters (NPR, Al Jazeera, DW, France 24) by default and includes them when toggled', () => {
    const pureIds = new Set(getIndependentSources({ includePublicBroadcasters: false }).map((s) => s.id));
    for (const id of ['npr', 'al-jazeera', 'deutsche-welle', 'france-24']) {
      expect(pureIds.has(id)).toBe(false);
    }

    const allIds = new Set(getIndependentSources({ includePublicBroadcasters: true }).map((s) => s.id));
    for (const id of ['npr', 'al-jazeera', 'deutsche-welle', 'france-24']) {
      expect(allIds.has(id)).toBe(true);
    }
  });

  it('parses RSS 2.0 items and strips HTML + unsafe schemes', () => {
    const propublica = NEWS_SOURCES.find((s) => s.id === 'propublica') as NewsSource;
    const items = parseFeedXml(SAMPLE_RSS, propublica, 5);
    expect(items).toHaveLength(1);
    expect(items[0].title).toBe('Public Utilities Audit & Ratepayer Report');
    expect(items[0].summary).toContain('AB-104');
    expect(items[0].summary).not.toContain('<b>');
  });

  it('parses YouTube Atom feeds including media:description, videoId, and format metadata', () => {
    const firstpost = NEWS_SOURCES.find((s) => s.id === 'firstpost-yt') as NewsSource;
    const items = parseFeedXml(SAMPLE_YOUTUBE_ATOM, firstpost, 5);
    expect(items).toHaveLength(1);
    expect(items[0].videoId).toBe('abc123XYZ89');
    expect(items[0].format).toBe('youtube');
    expect(items[0].link).toBe('https://www.youtube.com/watch?v=abc123XYZ89');
    expect(items[0].summary).toContain('Central bank settlement data');
    expect(items[0].editorialLens).toBe('multipolar_global');
  });

  it('ignores a video id that is not a YouTube id', () => {
    const firstpost = NEWS_SOURCES.find((s) => s.id === 'firstpost-yt') as NewsSource;
    const xml = SAMPLE_YOUTUBE_ATOM.replace('<yt:videoId>abc123XYZ89<', '<yt:videoId>../../evil?x=1<');
    const [item] = parseFeedXml(xml, firstpost, 5);
    expect(item.videoId).toBeUndefined();
    expect(item.thumbnailUrl).not.toContain('evil');
  });
});

describe('fetchIndependentNews', () => {
  afterEach(() => vi.restoreAllMocks());
  const propublica = NEWS_SOURCES.find((s) => s.id === 'propublica') as NewsSource;

  it('lets Next cache each feed for ten minutes, with a timeout', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(SAMPLE_RSS));
    const { items } = await fetchIndependentNews([propublica]);
    expect(items).toHaveLength(1);
    const init = fetchSpy.mock.calls[0][1] as RequestInit & { next?: { revalidate?: number } };
    expect(init.next).toEqual({ revalidate: 600 });
    expect(init.cache).toBeUndefined();
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it('stops reading a feed after 2 MB and keeps the items it has', async () => {
    const chunk = new Uint8Array(1024 * 1024).fill(32);
    let sent = 0;
    const endless = new ReadableStream<Uint8Array>({
      pull(controller) {
        controller.enqueue(sent === 0 ? new TextEncoder().encode(SAMPLE_RSS) : chunk);
        sent += 1;
      },
    });
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(endless));
    const { items } = await fetchIndependentNews([propublica]);
    expect(items).toHaveLength(1);
    expect(sent).toBeLessThanOrEqual(5);
  });
});
