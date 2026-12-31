import type { StoryCluster } from './patterns';
import { describeProvenance } from './decisionModel';

export interface CitedKeyPoint {
  /** The outlet's own words, unedited. */
  statement: string;
  sourceId: string;
  sourceName: string;
  sourceUrl: string;
  editorialLensLabel: string;
  /** Removed: no numeric fact score exists. Stays typed until NewsFeedClient drops it. */
  factScore?: never;
}

export interface VerboseClusterDossier {
  clusterKey: string;
  headline: string;
  executiveSummary: string;
  keyPoints: CitedKeyPoint[];
  /** Written by a human editor, never generated. */
  keyTakeaways: string[];
  neutralityAudit: { loadedTermCount: number };
}

const LOADED_RHETORIC_RE =
  /\b(shocking|bombshell|disastrous|catastrophic|evil|corrupt\s+regime|destroys|obliterates|humiliates|slams|blasts|rips)\b/gi;

export function countLoadedTerms(input: string): number {
  return (input.match(LOADED_RHETORIC_RE) ?? []).length;
}

/** Collects each outlet's original excerpt with its link. Adds no claims and changes no wording. */
export function generateVerboseClusterDossier(cluster: StoryCluster): VerboseClusterDossier {
  const keyPoints: CitedKeyPoint[] = cluster.items.map((item) => ({
    statement: item.summary || item.title,
    sourceId: item.sourceId,
    sourceName: item.sourceName,
    sourceUrl: item.link,
    editorialLensLabel: describeProvenance(item).lensLabel ?? 'Lens not recorded',
  }));
  const executiveSummary = keyPoints.map((kp) => `${kp.sourceName}: “${kp.statement}”`).join('\n\n');

  return {
    clusterKey: cluster.clusterKey,
    headline: cluster.headline,
    executiveSummary,
    keyPoints,
    keyTakeaways: [],
    neutralityAudit: { loadedTermCount: countLoadedTerms(executiveSummary) },
  };
}
