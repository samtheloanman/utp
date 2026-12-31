import { EDITORIAL_LENS_LABELS, type EditorialLens } from './sources';
import type { StoryCluster } from './patterns';
import { describeProvenance } from './decisionModel';

export interface LensFactGroup {
  lens: EditorialLens | null;
  lensLabel: string;
  facts: Array<{
    /** The outlet's own words, unedited. */
    claim: string;
    sourceName: string;
    sourceUrl: string;
  }>;
}

export interface CandidateSolution {
  title: string;
  mechanism: string;
  proposeHref: string;
}

export interface OppositeViewSynthesis {
  hasMultiLensComparison: boolean;
  statusNote: string;
  sideA: LensFactGroup;
  sideB: LensFactGroup;
  /** Written by a human editor, never generated. */
  correlatedSharedFacts: string[];
  /** Written by a human editor, never generated. */
  candidateSolutions: CandidateSolution[];
}

/** Puts original excerpts from two lenses side by side. Shared facts and solutions are left to human editors. */
export function correlateOppositeViews(cluster: StoryCluster): OppositeViewSynthesis {
  const byLens = new Map<EditorialLens, LensFactGroup>();
  for (const item of cluster.items) {
    const { lens, outlet, sourceUrl } = describeProvenance(item);
    if (!lens) continue;
    const group = byLens.get(lens) ?? { lens, lensLabel: EDITORIAL_LENS_LABELS[lens], facts: [] };
    group.facts.push({ claim: item.summary || item.title, sourceName: outlet, sourceUrl });
    byLens.set(lens, group);
  }

  const none: LensFactGroup = { lens: null, lensLabel: 'No contrasting source yet', facts: [] };
  const [sideA = none, sideB = none] = byLens.values();
  const hasMultiLensComparison = byLens.size >= 2;

  return {
    hasMultiLensComparison,
    statusNote: hasMultiLensComparison
      ? `Original excerpts from ${byLens.size} editorial lenses. Shared facts are added only by a human editor.`
      : 'Single-lens coverage so far — awaiting contrasting source.',
    sideA,
    sideB,
    correlatedSharedFacts: [],
    candidateSolutions: [],
  };
}
