export interface CitedArticleSource {
  name: string;
  url: string;
  lens?: string;
}

export interface ArticleSolutionSummary {
  title: string;
  mechanism: string;
}

export interface PublishedEditorialArticle {
  id: string;
  slug: string;
  title: string;
  subtitle: string | null;
  finalSummary: string;
  finalBody: string;
  keyTakeaways: string[];
  citedSources: CitedArticleSource[];
  correlatedSolutions: ArticleSolutionSummary[];
  status: 'draft' | 'published' | 'archived';
  license: string;
  publishedAt: string | null;
  approvedAt: string | null;
  humanEditorId: string | null;
}

export interface SyndicationPackets {
  canonicalUrl: string;
  substackGhostHtml: string;
  mediumCanonicalMarkdown: string;
  pressPitchText: string;
}

/** Returns a normalized http(s) URL, or null for anything else (javascript:, data:, relative, malformed). */
export function safeHref(url: string): string | null {
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

/** Serializes JSON for a <script> tag so that no value can close the tag. */
export function safeJsonLd(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
}

function linkableSources(article: PublishedEditorialArticle): CitedArticleSource[] {
  return article.citedSources.flatMap((s) => {
    const url = safeHref(s.url);
    return url ? [{ ...s, url }] : [];
  });
}

function markdownLink(label: string, url: string): string {
  const text = label.replace(/[\\[\]]/g, '\\$&');
  return `[${text}](${url.replace(/\(/g, '%28').replace(/\)/g, '%29')})`;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function escapeHtml(value: string): string {
  return escapeXml(value);
}

function filterHumanPublished(articles: readonly PublishedEditorialArticle[]): PublishedEditorialArticle[] {
  return articles.filter(
    (a) =>
      a.status === 'published' &&
      Boolean(a.humanEditorId) &&
      Boolean(a.approvedAt) &&
      a.finalBody.trim().length >= 120,
  );
}

function renderArticleBodyHtml(article: PublishedEditorialArticle, canonicalUrl: string): string {
  const paragraphs = article.finalBody
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${escapeHtml(p)}</p>`)
    .join('\n');

  const takeaways =
    article.keyTakeaways.length > 0
      ? `<h3>Key Takeaways</h3>\n<ul>${article.keyTakeaways.map((t) => `<li>${escapeHtml(t)}</li>`).join('')}</ul>`
      : '';

  const solutions =
    article.correlatedSolutions.length > 0
      ? `<h3>Fact-Correlated Civic Solutions</h3>\n<ul>${article.correlatedSolutions
          .map((s) => `<li><strong>${escapeHtml(s.title)}:</strong> ${escapeHtml(s.mechanism)}</li>`)
          .join('')}</ul>`
      : '';

  const sources = linkableSources(article);
  const citations =
    sources.length > 0
      ? `<h3>Sources Cited</h3>\n<ul>${sources
          .map((c) => `<li><a href="${escapeHtml(c.url)}" rel="noopener noreferrer">${escapeHtml(c.name)}</a></li>`)
          .join('')}</ul>`
      : '';

  const attribution = `<hr />\n<p><em>Originally published by <a href="${escapeHtml(canonicalUrl)}">Uniting the People Editorial Desk</a> under Creative Commons CC-BY-4.0. Independent newsrooms and newsletters may republish in full with canonical attribution.</em></p>`;

  return `<article>\n${paragraphs}\n${takeaways}\n${solutions}\n${citations}\n${attribution}\n</article>`;
}

export function buildSyndicationRssXml(
  articles: readonly PublishedEditorialArticle[],
  baseUrl = 'https://unitingthepeople.org',
): string {
  const base = baseUrl.replace(/\/+$/, '');
  const published = filterHumanPublished(articles);

  const itemsXml = published
    .map((a) => {
      const url = `${base}/news/articles/${encodeURIComponent(a.slug)}`;
      const pubDate = a.publishedAt ? new Date(a.publishedAt).toUTCString() : new Date().toUTCString();
      const html = renderArticleBodyHtml(a, url).replace(/]]>/g, ']]]]><![CDATA[>');
      return [
        '    <item>',
        `      <title>${escapeXml(a.title)}</title>`,
        `      <link>${escapeXml(url)}</link>`,
        `      <guid isPermaLink="true">${escapeXml(url)}</guid>`,
        `      <pubDate>${escapeXml(pubDate)}</pubDate>`,
        `      <dc:rights>${escapeXml(a.license || 'CC-BY-4.0')}</dc:rights>`,
        `      <description>${escapeXml(a.finalSummary)}</description>`,
        `      <content:encoded><![CDATA[${html}]]></content:encoded>`,
        '    </item>',
      ].join('\n');
    })
    .join('\n');

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:atom="http://www.w3.org/2005/Atom">',
    '  <channel>',
    '    <title>Uniting the People — Independent Multi-Perspective Civic Desk</title>',
    `    <link>${escapeXml(base)}/news</link>`,
    `    <atom:link href="${escapeXml(base)}/news/feed.xml" rel="self" type="application/rss+xml" />`,
    '    <description>Human-verified, non-partisan synthesis of independent investigative and global reporting (CC-BY-4.0).</description>',
    '    <copyright>Creative Commons Attribution 4.0 International (CC-BY-4.0)</copyright>',
    itemsXml,
    '  </channel>',
    '</rss>',
  ].join('\n');
}

export function buildSyndicationJsonFeed(
  articles: readonly PublishedEditorialArticle[],
  baseUrl = 'https://unitingthepeople.org',
) {
  const base = baseUrl.replace(/\/+$/, '');
  const published = filterHumanPublished(articles);

  return {
    version: 'https://jsonfeed.org/version/1.1',
    title: 'Uniting the People — Independent Multi-Perspective Civic Desk',
    home_page_url: `${base}/news`,
    feed_url: `${base}/news/feed.json`,
    description:
      'Human-verified, non-partisan synthesis of independent investigative and global reporting (CC-BY-4.0).',
    items: published.map((a) => {
      const url = `${base}/news/articles/${encodeURIComponent(a.slug)}`;
      return {
        id: a.id,
        url,
        title: a.title,
        summary: a.finalSummary,
        content_html: renderArticleBodyHtml(a, url),
        content_text: a.finalBody,
        date_published: a.publishedAt,
        tags: ['independent-media', 'fact-checked', a.license || 'CC-BY-4.0'],
      };
    }),
  };
}

export function buildArticleJsonLd(
  article: PublishedEditorialArticle,
  baseUrl = 'https://unitingthepeople.org',
): Record<string, unknown> {
  const base = baseUrl.replace(/\/+$/, '');
  const canonicalUrl = `${base}/news/articles/${encodeURIComponent(article.slug)}`;
  return {
    '@context': 'https://schema.org',
    '@type': 'NewsArticle',
    headline: article.title,
    alternativeHeadline: article.subtitle ?? undefined,
    description: article.finalSummary,
    mainEntityOfPage: canonicalUrl,
    url: canonicalUrl,
    datePublished: article.publishedAt ?? undefined,
    dateModified: article.approvedAt ?? article.publishedAt ?? undefined,
    isAccessibleForFree: true,
    license: 'https://creativecommons.org/licenses/by/4.0/',
    publisher: {
      '@type': 'Organization',
      name: 'Uniting the People',
      url: base,
    },
    citation: linkableSources(article).map((s) => ({
      '@type': 'CreativeWork',
      name: s.name,
      url: s.url,
    })),
  };
}

export function buildSyndicationPackets(
  article: PublishedEditorialArticle,
  baseUrl = 'https://unitingthepeople.org',
): SyndicationPackets {
  const base = baseUrl.replace(/\/+$/, '');
  const canonicalUrl = `${base}/news/articles/${encodeURIComponent(article.slug)}`;
  const substackGhostHtml = renderArticleBodyHtml(article, canonicalUrl);

  const mdTakeaways = article.keyTakeaways.map((t) => `- ${t}`).join('\n');
  const mdSolutions = article.correlatedSolutions
    .map((s) => `- **${s.title}:** ${s.mechanism}`)
    .join('\n');
  const sources = linkableSources(article);
  const mdSources = sources.map((s) => `- ${markdownLink(s.name, s.url)}`).join('\n');

  const mediumCanonicalMarkdown = [
    `# ${article.title}`,
    ...(article.subtitle ? ['', `_${article.subtitle}_`] : []),
    '',
    `> Summary: ${article.finalSummary}`,
    '',
    article.finalBody.trim(),
    ...(mdTakeaways ? [`\n## Key Takeaways\n\n${mdTakeaways}`] : []),
    ...(mdSolutions ? [`\n## Fact-Correlated Civic Solutions\n\n${mdSolutions}`] : []),
    ...(mdSources ? [`\n## Sources Cited\n\n${mdSources}`] : []),
    '',
    `---`,
    '',
    `*Originally published by [Uniting the People](${canonicalUrl}) under Creative Commons CC-BY-4.0. Free to republish with canonical link.*`,
  ].join('\n');

  const sourceListText = sources.map((s) => `${s.name} (${s.url})`).join('; ');
  const pressPitchText = [
    `REPUBLICATION & SYNDICATION BRIEF (CC-BY-4.0 — Free for Independent Desks)`,
    `Headline: ${article.title}`,
    `Canonical URL & Full-Text Feed: ${canonicalUrl} | ${base}/news/feed.xml`,
    `Summary: ${article.finalSummary}`,
    `Sources Cited: ${sourceListText || 'none listed'}`,
    `Note to Editors: Human-reviewed and spin-audited by the Uniting the People Editorial Desk. You may republish in full or excerpt under CC-BY-4.0 with attribution to ${canonicalUrl}.`,
  ].join('\n');

  return {
    canonicalUrl,
    substackGhostHtml,
    mediumCanonicalMarkdown,
    pressPitchText,
  };
}

export type PostizDraftResult =
  | { ok: true; draftId: string; mode: 'draft' }
  | { ok: false; error: string };

/**
 * Creates a strictly human-gated DRAFT inside Postiz (`type: "draft"`).
 * Never publishes live (`"now"`) or schedules outwardly without manual Postiz review.
 */
export async function pushPostizDraft(
  article: PublishedEditorialArticle,
  config: {
    apiUrl?: string;
    apiKey?: string;
    integrationId?: string;
    channelType?: string;
    baseUrl?: string;
  } = {},
): Promise<PostizDraftResult> {
  if (article.status !== 'published' || !article.humanEditorId || !article.approvedAt) {
    return { ok: false, error: 'Only human-approved published articles may be staged as Postiz drafts' };
  }

  const apiUrl = (config.apiUrl ?? process.env.POSTIZ_API_URL ?? '').replace(/\/+$/, '');
  const apiKey = (config.apiKey ?? process.env.POSTIZ_API_KEY ?? '').trim();
  const integrationId = (config.integrationId ?? process.env.POSTIZ_DEFAULT_INTEGRATION_ID ?? '').trim();

  if (!apiUrl || !apiKey || !integrationId) {
    return { ok: false, error: 'Postiz integration credentials are not configured' };
  }

  const base = (config.baseUrl ?? 'https://unitingthepeople.org').replace(/\/+$/, '');
  const canonicalUrl = `${base}/news/articles/${encodeURIComponent(article.slug)}`;
  const citedNames = article.citedSources.map((s) => s.name).slice(0, 4).join(', ');
  const draftContent = [
    article.title,
    '',
    article.finalSummary,
    citedNames ? `Sources compared: ${citedNames}` : '',
    `Read & verify primary sources: ${canonicalUrl}`,
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const res = await fetch(`${apiUrl}/public/v1/posts`, {
      method: 'POST',
      signal: AbortSignal.timeout(6000),
      headers: {
        Authorization: apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        type: 'draft',
        date: new Date().toISOString(),
        shortLink: false,
        tags: [],
        posts: [
          {
            integration: { id: integrationId },
            value: [{ content: draftContent, image: [] }],
            settings: { __type: config.channelType ?? 'linkedin' },
          },
        ],
      }),
    });

    if (!res.ok) {
      return { ok: false, error: `Postiz HTTP ${res.status}` };
    }

    const body = (await res.json()) as Array<{ postId?: string; id?: string }> | { postId?: string; id?: string };
    const first = Array.isArray(body) ? body[0] : body;
    const draftId = first?.postId ?? first?.id ?? `draft-${article.slug}`;
    return { ok: true, draftId, mode: 'draft' };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : 'Postiz request failed' };
  }
}
