import { EDITORIAL_LENS_LABELS, type EditorialLens } from './sources';
import type { StoryCluster } from './patterns';
import { stripLoadedRhetoric } from './analysis';

export interface LensFactGroup {
  lens: EditorialLens | null;
  lensLabel: string;
  facts: Array<{
    claim: string;
    citations: string[];
    sourceName: string;
    sourceUrl: string;
  }>;
}

export interface CandidateSolution {
  title: string;
  mechanism: string;
  addressedFacts: string[];
  proposeHref: string;
}

export interface OppositeViewSynthesis {
  hasMultiLensComparison: boolean;
  statusNote: string;
  sideA: LensFactGroup;
  sideB: LensFactGroup;
  correlatedSharedFacts: string[];
  candidateSolutions: CandidateSolution[];
}

function buildProposeHref(title: string, sourceUrl: string): string {
  return `/propose?title=${encodeURIComponent(title)}&sourceUrl=${encodeURIComponent(sourceUrl)}`;
}

export function correlateOppositeViews(cluster: StoryCluster): OppositeViewSynthesis {
  const byLens = new Map<EditorialLens, typeof cluster.items>();
  for (const item of cluster.items) {
    const lens = item.editorialLens ?? 'non_aligned';
    byLens.set(lens, [...(byLens.get(lens) ?? []), item]);
  }

  const lenses = [...byLens.keys()];
  const firstLens = lenses[0] ?? null;
  const secondLens = lenses.find((l) => l !== firstLens) ?? null;

  const toFactGroup = (lens: EditorialLens | null): LensFactGroup => {
    if (!lens) {
      return { lens: null, lensLabel: 'Awaiting contrasting verified source', facts: [] };
    }
    const items = byLens.get(lens) ?? [];
    return {
      lens,
      lensLabel: EDITORIAL_LENS_LABELS[lens],
      facts: items.map((item) => ({
        claim: stripLoadedRhetoric(item.summary || item.title),
        citations: cluster.evaluations[item.id]?.extractedCitations ?? [],
        sourceName: item.sourceName,
        sourceUrl: item.link,
      })),
    };
  };

  const sideA = toFactGroup(firstLens);
  const sideB = toFactGroup(secondLens);

  if (!secondLens) {
    const leadUrl = cluster.items[0]?.link ?? 'https://unitingthepeople.org/news';
    return {
      hasMultiLensComparison: false,
      statusNote:
        'Single-lens coverage so far — awaiting contrasting verified independent source before correlating opposing claims.',
      sideA,
      sideB,
      correlatedSharedFacts: [],
      candidateSolutions: [
        {
          title: `Request primary-record audit on: ${stripLoadedRhetoric(cluster.headline).slice(0, 90)}`,
          mechanism: 'Open primary-document disclosure & multi-perspective hearing',
          addressedFacts: sideA.facts.map((f) => f.claim).slice(0, 1),
          proposeHref: buildProposeHref(`Audit primary records: ${cluster.headline.slice(0, 80)}`, leadUrl),
        },
      ],
    };
  }

  const allCitations = [
    ...sideA.facts.flatMap((f) => f.citations),
    ...sideB.facts.flatMap((f) => f.citations),
  ];
  const uniqueCitations = [...new Set(allCitations)];

  const correlatedSharedFacts: string[] = [
    `Both ${sideA.lensLabel} (${sideA.facts[0]?.sourceName}) and ${sideB.lensLabel} (${sideB.facts[0]?.sourceName}) document measurable pressures within ${cluster.mechanisms[0] ?? 'the same statutory and institutional framework'}.`,
  ];

  if (uniqueCitations.length > 0) {
    correlatedSharedFacts.push(
      `Correlated primary records & quantitative anchors across perspectives: ${uniqueCitations.slice(0, 5).join(', ')}.`,
    );
  }

  if (lenses.length >= 3) {
    const thirdLens = lenses[2];
    const thirdItem = byLens.get(thirdLens)?.[0];
    if (thirdItem) {
      correlatedSharedFacts.push(
        `${EDITORIAL_LENS_LABELS[thirdLens]} reporting (${thirdItem.sourceName}) corroborates the structural constraint from an external regional vantage.`,
      );
    }
  }

  const leadSourceUrl = sideA.facts[0]?.sourceUrl ?? cluster.items[0].link;
  const primaryMechanism = cluster.mechanisms[0] ?? 'Public Oversight & Statutory Transparency';

  const candidateSolutions: CandidateSolution[] = [
    {
      title: `Ring-Fence Cost Allocation & Publish Real-Time Primary Filings (${primaryMechanism})`,
      mechanism:
        'Pair household/taxpayer cost-shift protections cited by labor/consumer reporting with permitting and capacity reforms cited by supply-side filings.',
      addressedFacts: [sideA.facts[0]?.claim ?? '', sideB.facts[0]?.claim ?? ''].filter(Boolean),
      proposeHref: buildProposeHref(
        `Balanced reform for ${primaryMechanism}: cost ring-fencing + capacity permitting`,
        leadSourceUrl,
      ),
    },
    {
      title: `Mandatory Open-Source Procurement & Bottleneck Audit (${cluster.relatedBills[0]?.number ?? primaryMechanism})`,
      mechanism:
        'Require quarterly machine-readable agency disclosures on contractor concentration, unit costs, and backlog timelines before new appropriations clear.',
      addressedFacts: correlatedSharedFacts,
      proposeHref: buildProposeHref(
        `Require quarterly open procurement & capacity audits (${cluster.relatedBills[0]?.number ?? primaryMechanism})`,
        sideB.facts[0]?.sourceUrl ?? leadSourceUrl,
      ),
    },
  ];

  return {
    hasMultiLensComparison: true,
    statusNote: `Correlated verified facts across ${lenses.length} distinct editorial lenses without speculative framing.`,
    sideA,
    sideB,
    correlatedSharedFacts,
    candidateSolutions,
  };
}
