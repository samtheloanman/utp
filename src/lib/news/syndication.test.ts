import { describe, expect, it, vi, afterEach } from 'vitest';
import {
  buildSyndicationRssXml,
  buildSyndicationJsonFeed,
  buildArticleJsonLd,
  buildSyndicationPackets,
  pushPostizDraft,
  safeHref,
  safeJsonLd,
  type PublishedEditorialArticle,
} from './syndication';

const PUBLISHED_ARTICLE: PublishedEditorialArticle = {
  id: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
  slug: 'ai-grid-ratepayer-baseload-synthesis',
  title: 'How AI Data Center Power Contracts Affect Household Utility Rates & Grid Permits',
  subtitle: 'Cross-spectrum fact synthesis from state utility dockets and FERC reliability filings',
  finalSummary:
    'Utility commission filings in Virginia and Ohio alongside FERC auction records confirm concurrent transmission cost shifts and baseload permitting bottlenecks.',
  finalBody:
    'State utility commission dockets in Virginia and Ohio alongside FERC reliability filings demonstrate two concurrent facts: residential ratepayers face transmission upgrade surcharges while regional baseload retirements outpace new interconnection permits.\n\nIndependent reporting across labor, conservative, and global desks converges on ring-fencing hyperscale industrial power tariffs and fast-tracking high-voltage transformer procurement.',
  keyTakeaways: [
    'Ring-fence hyperscale industrial transmission upgrades from residential rate bases.',
    'Publish quarterly machine-readable transformer procurement and interconnection queue data.',
  ],
  citedSources: [
    { name: 'The Lever', url: 'https://www.levernews.com/data-center-grid-rates', lens: 'left_independent' },
    {
      name: 'The American Conservative',
      url: 'https://www.theamericanconservative.com/grid-baseload-ai-demand',
      lens: 'right_independent',
    },
    { name: 'Firstpost', url: 'https://www.youtube.com/watch?v=gridCompute99', lens: 'multipolar_global' },
  ],
  correlatedSolutions: [
    {
      title: 'Dedicated Hyperscale Industrial Tariff Class',
      mechanism: 'Prevent household cross-subsidization while expediting self-funded generation interconnects.',
    },
  ],
  status: 'published',
  license: 'CC-BY-4.0',
  publishedAt: '2026-12-26T18:00:00.000Z',
  approvedAt: '2026-12-26T18:00:00.000Z',
  humanEditorId: '11111111-1111-4111-8111-111111111111',
};

const DRAFT_ARTICLE: PublishedEditorialArticle = {
  ...PUBLISHED_ARTICLE,
  id: 'bbbbbbbb-bbbb-4ccc-8ddd-eeeeeeeeeeee',
  slug: 'unpublished-draft-item',
  status: 'draft',
  publishedAt: null,
  approvedAt: null,
};

describe('Syndication Feeds, JSON-LD, Press Pitch Packets & Human-Gated Postiz Draft Hook', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('emits full-text CC-BY-4.0 RSS 2.0 and JSON Feed 1.1 containing strictly human-published articles', () => {
    const rss = buildSyndicationRssXml([PUBLISHED_ARTICLE, DRAFT_ARTICLE], 'https://unitingthepeople.org');
    expect(rss).toContain('<rss version="2.0"');
    expect(rss).toContain('ai-grid-ratepayer-baseload-synthesis');
    expect(rss).not.toContain('unpublished-draft-item');
    expect(rss).toContain('CC-BY-4.0');
    expect(rss).toContain('<content:encoded>');

    const jsonFeed = buildSyndicationJsonFeed([PUBLISHED_ARTICLE, DRAFT_ARTICLE], 'https://unitingthepeople.org');
    expect(jsonFeed.items).toHaveLength(1);
    expect(jsonFeed.items[0].url).toBe(
      'https://unitingthepeople.org/news/articles/ai-grid-ratepayer-baseload-synthesis',
    );
  });

  it('generates Schema.org NewsArticle JSON-LD and Substack/Medium/Press republish packets with multi-side citations', () => {
    const jsonLd = buildArticleJsonLd(PUBLISHED_ARTICLE, 'https://unitingthepeople.org');
    expect(jsonLd['@type']).toBe('NewsArticle');
    expect(jsonLd.isAccessibleForFree).toBe(true);
    expect(jsonLd.license).toContain('creativecommons.org/licenses/by/4.0');
    expect(Array.isArray(jsonLd.citation)).toBe(true);

    const packets = buildSyndicationPackets(PUBLISHED_ARTICLE, 'https://unitingthepeople.org');
    expect(packets.substackGhostHtml).toContain('Creative Commons CC-BY-4.0');
    expect(packets.substackGhostHtml).toContain('https://www.levernews.com/data-center-grid-rates');
    expect(packets.mediumCanonicalMarkdown).toContain(
      'https://unitingthepeople.org/news/articles/ai-grid-ratepayer-baseload-synthesis',
    );
    expect(packets.pressPitchText).toContain('Firstpost');
  });

  it('refuses unpublished drafts and hard-locks Postiz API requests to type="draft"', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');

    const refused = await pushPostizDraft(DRAFT_ARTICLE, {
      apiUrl: 'http://localhost:4007/api',
      apiKey: 'postiz-secret-key',
      integrationId: 'int-linkedin-1',
    });
    expect(refused.ok).toBe(false);
    expect(fetchSpy).not.toHaveBeenCalled();

    fetchSpy.mockResolvedValueOnce(
      new Response(JSON.stringify([{ postId: 'postiz-draft-777' }]), { status: 201 }),
    );

    const sent = await pushPostizDraft(PUBLISHED_ARTICLE, {
      apiUrl: 'http://localhost:4007/api',
      apiKey: 'postiz-secret-key',
      integrationId: 'int-linkedin-1',
      baseUrl: 'https://unitingthepeople.org',
    });
    expect(sent.ok).toBe(true);
    if (sent.ok) {
      expect(sent.draftId).toBe('postiz-draft-777');
    }

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [calledUrl, calledInit] = fetchSpy.mock.calls[0];
    expect(calledUrl).toBe('http://localhost:4007/api/public/v1/posts');
    expect((calledInit?.headers as Record<string, string>).Authorization).toBe('postiz-secret-key');
    const parsedPayload = JSON.parse(String(calledInit?.body));
    expect(parsedPayload.type).toBe('draft');
  });

  it.each(['javascript:alert(1)', ' JaVaScRiPt:alert(1)', 'java\nscript:alert(1)', 'data:text/html,x', '//x.org', '', 'nope'])(
    'safeHref rejects %j',
    (url) => expect(safeHref(url)).toBeNull(),
  );

  it('safeHref keeps http(s) links and safeJsonLd cannot close a script tag', () => {
    expect(safeHref(' https://example.org/a?b=1 ')).toBe('https://example.org/a?b=1');
    const value = { t: '</script><script>alert(1)</script> & more' };
    expect(safeJsonLd(value)).not.toMatch(/[<>&]/);
    expect(JSON.parse(safeJsonLd(value))).toEqual(value);
  });

  it('drops unsafe citation links from every output', () => {
    const article = {
      ...PUBLISHED_ARTICLE,
      citedSources: [
        { name: 'Bad', url: 'javascript:alert(1)' },
        { name: 'A [b]', url: 'https://example.org/x_(y)' },
      ],
    };
    const packets = buildSyndicationPackets(article);
    const everything = [
      JSON.stringify(packets),
      buildSyndicationRssXml([article]),
      JSON.stringify(buildSyndicationJsonFeed([article])),
      JSON.stringify(buildArticleJsonLd(article)),
    ].join();
    expect(everything).not.toContain('javascript:');
    expect(packets.mediumCanonicalMarkdown).toContain('- [A \\[b\\]](https://example.org/x_%28y%29)');
  });

  it('keeps blank lines between Markdown blocks', () => {
    const md = buildSyndicationPackets(PUBLISHED_ARTICLE).mediumCanonicalMarkdown;
    expect(md.split('\n').slice(0, 5)).toEqual([
      `# ${PUBLISHED_ARTICLE.title}`,
      '',
      `_${PUBLISHED_ARTICLE.subtitle}_`,
      '',
      `> Summary: ${PUBLISHED_ARTICLE.finalSummary}`,
    ]);
    expect(md).toContain(`\n\n${PUBLISHED_ARTICLE.finalBody}\n\n## Key Takeaways\n\n- `);
    expect(md).toContain('\n\n---\n\n*Originally');
  });
});
