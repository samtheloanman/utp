import { describe, it, expect, vi, beforeEach } from 'vitest';
import { parseFeedXml, fetchIndependentNews } from './rss';
import type { NewsSource } from './sources';

const SOURCE_A: NewsSource = {
  id: 'src-a',
  name: 'Source A',
  tier: 'nonprofit_investigative',
  region: 'US',
  feedUrl: 'https://a.example/rss.xml',
  siteUrl: 'https://a.example',
};

const SOURCE_B: NewsSource = {
  id: 'src-b',
  name: 'Source B',
  tier: 'global',
  region: 'Global',
  feedUrl: 'https://b.example/atom.xml',
  siteUrl: 'https://b.example',
};

describe('parseFeedXml', () => {
  it('parses RSS 2.0 items with CDATA, strips HTML, and rejects unsafe links', () => {
    const xml = `<?xml version="1.0"?>
      <rss><channel>
        <item>
          <title><![CDATA[Public Budget Audit &amp; Findings]]></title>
          <link>https://a.example/story-1</link>
          <pubDate>Mon, 07 Dec 2026 12:00:00 GMT</pubDate>
          <description><![CDATA[<p>Read the <strong>full</strong> report.</p>]]></description>
        </item>
        <item>
          <title>Bad XSS Link</title>
          <link>javascript:alert(1)</link>
        </item>
      </channel></rss>`;

    const items = parseFeedXml(xml, SOURCE_A);
    expect(items).toHaveLength(1);
    expect(items[0].title).toBe('Public Budget Audit & Findings');
    expect(items[0].link).toBe('https://a.example/story-1');
    expect(items[0].summary).toBe('Read the full report.');
  });

  it('parses Atom entries with alternate link', () => {
    const xml = `<?xml version="1.0"?>
      <feed xmlns="http://www.w3.org/2005/Atom">
        <entry>
          <title>Global Energy Transition</title>
          <link rel="alternate" href="https://b.example/atom-1" />
          <updated>2026-12-07T10:00:00Z</updated>
          <summary>Summary text here.</summary>
        </entry>
      </feed>`;

    const items = parseFeedXml(xml, SOURCE_B);
    expect(items).toHaveLength(1);
    expect(items[0].link).toBe('https://b.example/atom-1');
    expect(items[0].tier).toBe('global');
  });
});

describe('fetchIndependentNews', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('deduplicates links, sorts newest-first, and survives failed feeds', async () => {
    const fetchMock = vi.fn(async (url: string) => {
      if (url === SOURCE_A.feedUrl) {
        return new Response(
          `<rss><channel>
            <item><title>Older</title><link>https://a.example/1</link><pubDate>Sun, 06 Dec 2026 10:00:00 GMT</pubDate></item>
            <item><title>Newer</title><link>https://a.example/2/</link><pubDate>Mon, 07 Dec 2026 10:00:00 GMT</pubDate></item>
          </channel></rss>`,
          { status: 200 },
        );
      }
      throw new Error('network timeout');
    });
    vi.stubGlobal('fetch', fetchMock);

    const res = await fetchIndependentNews([SOURCE_A, SOURCE_B]);
    expect(res.activeSourceCount).toBe(1);
    expect(res.failedSourceCount).toBe(1);
    expect(res.items.map((i) => i.title)).toEqual(['Newer', 'Older']);
  });
});
