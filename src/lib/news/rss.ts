import {
  getIndependentSources,
  type EditorialLens,
  type FeedFormat,
  type FundingModel,
  type NewsSource,
  type NewsTier,
} from './sources';
import { verifySourceMediaRelevance } from './thumbnails';

export interface NewsItem {
  id: string;
  title: string;
  link: string;
  publishedAt: string;
  sourceId: string;
  sourceName: string;
  tier: NewsTier;
  region: string;
  summary: string;
  format?: FeedFormat;
  editorialLens?: EditorialLens;
  fundingModel?: FundingModel;
  videoId?: string;
  thumbnailUrl?: string;
}

const YOUTUBE_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const MAX_FEED_BYTES = 2 * 1024 * 1024;

export interface NewsFeedResult {
  items: NewsItem[];
  activeSourceCount: number;
  failedSourceCount: number;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));
}

function cleanText(input: string, maxLen = 360): string {
  const plain = decodeHtmlEntities(input)
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (plain.length <= maxLen) return plain;
  return `${plain.slice(0, maxLen - 1).trimEnd()}…`;
}

function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function extractTag(block: string, tagName: string): string {
  const escaped = tagName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`<${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${escaped}>`, 'i');
  const match = block.match(re);
  return match ? match[1].trim() : '';
}

function extractAtomLink(block: string): string {
  const attrMatch =
    block.match(/<link[^>]*rel=["']alternate["'][^>]*href=["']([^"']+)["'][^>]*\/?>/i) ||
    block.match(/<link[^>]*href=["']([^"']+)["'][^>]*rel=["']alternate["'][^>]*\/?>/i) ||
    block.match(/<link[^>]*href=["']([^"']+)["'][^>]*\/?>/i);
  if (attrMatch?.[1]) return attrMatch[1].trim();
  return extractTag(block, 'link');
}

function extractThumbnail(block: string, videoId: string | undefined, title: string): string | undefined {
  const candidates: string[] = [];
  if (videoId) {
    candidates.push(`https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`);
  }
  const patterns = [
    /<media:thumbnail[^>]*url=["']([^"']+)["'][^>]*\/?>/i,
    /<media:content[^>]*medium=["']image["'][^>]*url=["']([^"']+)["'][^>]*\/?>/i,
    /<media:content[^>]*url=["']([^"']+\.(?:jpg|jpeg|png|webp)(?:\?[^"']*)?)["'][^>]*\/?>/i,
    /<enclosure[^>]*type=["']image\/[^"']+["'][^>]*url=["']([^"']+)["'][^>]*\/?>/i,
    /<enclosure[^>]*url=["']([^"']+)["'][^>]*type=["']image\/[^"']+["'][^>]*\/?>/i,
    /<img[^>]*src=["']([^"']+)["'][^>]*>/i,
  ];
  for (const re of patterns) {
    const m = block.match(re);
    if (m?.[1]) candidates.push(decodeHtmlEntities(m[1]).trim());
  }
  for (const url of candidates) {
    if (!isSafeHttpUrl(url)) continue;
    const verified = verifySourceMediaRelevance(url, title);
    if (verified.isRelevant && verified.sanitizedUrl) return verified.sanitizedUrl;
  }
  return undefined;
}

function normalizeDate(raw: string): string {
  const d = new Date(raw.trim());
  return Number.isNaN(d.getTime()) ? new Date(0).toISOString() : d.toISOString();
}

export function parseFeedXml(xml: string, source: NewsSource, limit = 6): NewsItem[] {
  const items: NewsItem[] = [];
  const rssBlocks = xml.match(/<item(?:\s[^>]*)?>[\s\S]*?<\/item>/gi) ?? [];
  const atomBlocks = rssBlocks.length > 0 ? [] : (xml.match(/<entry(?:\s[^>]*)?>[\s\S]*?<\/entry>/gi) ?? []);
  const blocks = rssBlocks.length > 0 ? rssBlocks : atomBlocks;

  for (const block of blocks) {
    if (items.length >= limit) break;

    const rawTitle = extractTag(block, 'title');
    const rawVideoId = extractTag(block, 'yt:videoId');
    const videoId = YOUTUBE_ID_RE.test(rawVideoId) ? rawVideoId : undefined;
    const rawLink =
      rssBlocks.length > 0
        ? extractTag(block, 'link')
        : extractAtomLink(block) || (videoId ? `https://www.youtube.com/watch?v=${videoId}` : '');
    const link = decodeHtmlEntities(rawLink).trim();
    if (!rawTitle || !isSafeHttpUrl(link)) continue;

    const title = cleanText(rawTitle, 220);
    if (!title) continue;

    const rawDate =
      extractTag(block, 'pubDate') ||
      extractTag(block, 'published') ||
      extractTag(block, 'updated') ||
      extractTag(block, 'dc:date');

    const rawSummary =
      extractTag(block, 'media:description') ||
      extractTag(block, 'description') ||
      extractTag(block, 'summary') ||
      extractTag(block, 'content:encoded') ||
      extractTag(block, 'content');

    const thumbnailUrl = extractThumbnail(block, videoId, title);

    items.push({
      id: `${source.id}:${link}`,
      title,
      link,
      publishedAt: rawDate ? normalizeDate(rawDate) : new Date(0).toISOString(),
      sourceId: source.id,
      sourceName: source.name,
      tier: source.tier,
      region: source.region,
      summary: cleanText(rawSummary, 340),
      format: source.format,
      editorialLens: source.editorialLens,
      fundingModel: source.fundingModel,
      ...(videoId ? { videoId } : {}),
      ...(thumbnailUrl ? { thumbnailUrl } : {}),
    });
  }

  return items;
}

/** Reads at most maxBytes. Feeds list newest items first, so a cut feed still has the ones we use. */
async function readCapped(res: Response, maxBytes = MAX_FEED_BYTES): Promise<string> {
  if (!res.body) return '';
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let text = '';
  let remaining = maxBytes;
  while (remaining > 0) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    text += decoder.decode(value.subarray(0, remaining), { stream: true });
    remaining -= value.byteLength;
  }
  await reader.cancel();
  return text;
}

export async function fetchIndependentNews(
  sources: NewsSource[] = getIndependentSources({ includePublicBroadcasters: true }),
  limitPerSource = 5,
): Promise<NewsFeedResult> {
  const results = await Promise.allSettled(
    sources.map(async (source) => {
      const res = await fetch(source.feedUrl, {
        signal: AbortSignal.timeout(5500),
        next: { revalidate: 600 },
        headers: { 'User-Agent': 'UnitingThePeople/1.0 (+https://unitingthepeople.org)' },
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const xml = await readCapped(res);
      return parseFeedXml(xml, source, limitPerSource);
    }),
  );

  const seenLinks = new Set<string>();
  const items: NewsItem[] = [];
  let activeSourceCount = 0;
  let failedSourceCount = 0;

  for (const result of results) {
    if (result.status === 'fulfilled') {
      activeSourceCount += 1;
      for (const item of result.value) {
        const normalized = item.link.replace(/\/+$/, '');
        if (seenLinks.has(normalized)) continue;
        seenLinks.add(normalized);
        items.push(item);
      }
    } else {
      failedSourceCount += 1;
    }
  }

  items.sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());

  return { items, activeSourceCount, failedSourceCount };
}
