import type { StoredBill } from '@/lib/civic/storedBills';
import type { NewsItem } from './rss';
import { EDITORIAL_LENS_LABELS, type EditorialLens } from './sources';
import { describeProvenance } from './decisionModel';

export interface PatternBridge {
  targetHeadline: string;
  rationale: string;
}

export interface StoryCluster {
  clusterKey: string;
  headline: string;
  mechanisms: string[];
  items: NewsItem[];
  distinctLenses: EditorialLens[];
  isCrossSpectrumConvergence: boolean;
  /** Removed: no numeric fact score exists. Stays typed until NewsFeedClient drops its badge. */
  averageFactScore?: never;
  relatedBills: StoredBill[];
  patternBridges: PatternBridge[];
}

export interface PatternGraphResult {
  /** Always empty: see buildStoryClustersAndPatterns. */
  clusters: StoryCluster[];
  /** Every story, newest first. */
  stories: NewsItem[];
  lensDistribution: Record<EditorialLens, number>;
}

/** Wraps one story so it can go through the dossier builder. It makes no claim about other stories. */
export function singleStoryCluster(item: NewsItem): StoryCluster {
  const { lens } = describeProvenance(item);
  const slug = item.link
    .toLowerCase()
    .replace(/^https?:\/\/(www\.)?/, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(-60); // The desk cuts article slugs at 90 characters; keep the distinguishing tail inside that.
  return {
    clusterKey: `${item.sourceId}-${slug}`,
    headline: item.title,
    mechanisms: [],
    items: [item],
    distinctLenses: lens ? [lens] : [],
    isCrossSpectrumConvergence: false,
    relatedBills: [],
    patternBridges: [],
  };
}

/**
 * Lists stories newest first and counts them by lens.
 *
 * shortcut: grouping is off. Word-overlap matching joined unrelated stories, so no
 * clusters are returned until a matcher using named entities and a time window
 * passes the real headlines in patterns.test.ts.
 */
export function buildStoryClustersAndPatterns(
  items: readonly NewsItem[],
  _storedBills: readonly StoredBill[] = [],
): PatternGraphResult {
  const lensDistribution = Object.fromEntries(
    Object.keys(EDITORIAL_LENS_LABELS).map((lens) => [lens, 0]),
  ) as Record<EditorialLens, number>;
  for (const item of items) {
    const { lens } = describeProvenance(item);
    if (lens) lensDistribution[lens] += 1;
  }
  const stories = [...items].sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));
  return { clusters: [], stories, lensDistribution };
}
