import { REGIONAL_PRIORITY_TOPICS, type TargetRegionKey } from '@/data/regionalPriorityTopics';
import type { NewsItem } from '@/lib/news/rss';
import { safeHref } from '@/lib/news/syndication';
import { SOURCE_BY_ID } from './coverage';

const TRACKING_PARAM_RE = /^(utm_\w+|fbclid|gclid|mc_cid|mc_eid)$/i;
const MIN_SUBJECTS = 2;

/** The same article under a tracking link, fragment or trailing slash gives one URL. */
export function canonicalUrl(raw: string): string | null {
  const href = safeHref(raw);
  if (!href) return null;
  const url = new URL(href);
  url.hash = '';
  for (const key of [...url.searchParams.keys()]) if (TRACKING_PARAM_RE.test(key)) url.searchParams.delete(key);
  url.pathname = url.pathname.replace(/\/+$/, '') || '/';
  return url.toString();
}

/** Names that place a headline in a region. US stories rarely name their country, so the outlet decides. */
const REGION_IN_TITLE: Partial<Record<TargetRegionKey, RegExp>> = {
  china: /\b(china|chinese|beijing|taiwan|taiwanese)\b/i,
  ukraine: /\b(ukraine|ukrainian|kyiv)\b/i,
  russia: /\b(russia|russian|moscow|kremlin)\b/i,
  india: /\b(india|indian|new delhi)\b/i,
  iran: /\b(iran|iranian|tehran)\b/i,
  palestine: /\b(palestine|palestinian|palestinians|gaza|west bank)\b/i,
  israel: /\b(israel|israeli)\b/i,
};

function wordPattern(keyword: string): RegExp {
  return new RegExp(`\\b${keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
}

const TOPIC_MATCHERS = REGIONAL_PRIORITY_TOPICS.map((topic) => {
  const region = REGION_IN_TITLE[topic.regionKey];
  return {
    slug: topic.slug,
    region,
    // The region's own name says nothing about the subject.
    subjects: topic.keywords.filter((k) => !region?.test(k)).map(wordPattern),
  };
});

function regionFits(region: RegExp | undefined, title: string, outletRegion: string): boolean {
  if (region) return region.test(title);
  return /^USA?\b/.test(outletRegion) && !Object.values(REGION_IN_TITLE).some((other) => other.test(title));
}

/**
 * Files a story under a regional topic only when the title fits the region and names a
 * subject, the text names at least two subjects, and no other topic matches as well.
 * Anything less certain stays without a topic, because topics decide the coverage counts.
 */
export function matchTopic(title: string, excerpt: string, outletRegion: string): string | null {
  const text = `${title} ${excerpt}`;
  const [best, next] = TOPIC_MATCHERS.filter(
    (t) => regionFits(t.region, title, outletRegion) && t.subjects.some((p) => p.test(title)),
  )
    .map((t) => ({ slug: t.slug, hits: t.subjects.filter((p) => p.test(text)).length }))
    .filter((t) => t.hits >= MIN_SUBJECTS)
    .sort((a, b) => b.hits - a.hits);
  return best && best.hits !== next?.hits ? best.slug : null;
}

/** Rows for ingest_stories. Items without a usable link, date or known source are dropped. */
export function toStoryRows(items: readonly NewsItem[]) {
  return items.flatMap((item) => {
    const url = canonicalUrl(item.link);
    const source = SOURCE_BY_ID.get(item.sourceId);
    // The feed parser reports a missing date as 1970.
    if (!url || !source || !(Date.parse(item.publishedAt) > 0)) return [];
    return [
      {
        url,
        source_id: source.id,
        lens: source.editorialLens,
        title: item.title.slice(0, 500),
        raw_excerpt: item.summary,
        thumbnail_url: item.thumbnailUrl ? safeHref(item.thumbnailUrl) : null,
        topic_slug: matchTopic(item.title, item.summary, source.region),
        published_at: item.publishedAt,
      },
    ];
  });
}
