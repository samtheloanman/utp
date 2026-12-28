import { EDITORIAL_LENS_LABELS } from './sources';
import type { StoryCluster } from './patterns';

export interface CitedKeyPoint {
  statement: string;
  sourceId: string;
  sourceName: string;
  sourceUrl: string;
  editorialLensLabel: string;
  factScore: number;
}

export interface VerboseClusterDossier {
  clusterKey: string;
  headline: string;
  executiveSummary: string;
  keyPoints: CitedKeyPoint[];
  primaryEvidenceLedger: string[];
  keyTakeaways: string[];
  neutralityAudit: {
    loadedTermCount: number;
    allPointsCited: boolean;
    requiresHumanEditorialGate: true;
  };
}

const LOADED_RHETORIC_RE =
  /\b(shocking|bombshell|disastrous|catastrophic|evil|corrupt\s+regime|destroys|obliterates|humiliates|slams|blasts|rips)\b/gi;

export function stripLoadedRhetoric(input: string): string {
  return input
    .replace(LOADED_RHETORIC_RE, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function countLoadedTerms(input: string): number {
  return (input.match(LOADED_RHETORIC_RE) ?? []).length;
}

export function generateVerboseClusterDossier(cluster: StoryCluster): VerboseClusterDossier {
  const keyPoints: CitedKeyPoint[] = cluster.items.map((item) => {
    const ev = cluster.evaluations[item.id];
    const cleanClaim = stripLoadedRhetoric(item.summary || item.title);
    const lensLabel = item.editorialLens
      ? EDITORIAL_LENS_LABELS[item.editorialLens]
      : 'Independent Desk';
    return {
      statement: `${cleanClaim} [${item.sourceName}]`,
      sourceId: item.sourceId,
      sourceName: item.sourceName,
      sourceUrl: item.link,
      editorialLensLabel: lensLabel,
      factScore: ev?.factScore ?? cluster.averageFactScore,
    };
  });

  const primaryEvidenceLedger: string[] = [];
  for (const item of cluster.items) {
    const ev = cluster.evaluations[item.id];
    for (const citation of ev?.extractedCitations ?? []) {
      const entry = `${citation} (cited by ${item.sourceName})`;
      if (!primaryEvidenceLedger.includes(entry)) primaryEvidenceLedger.push(entry);
    }
  }
  if (primaryEvidenceLedger.length === 0) {
    for (const item of cluster.items.slice(0, 3)) {
      primaryEvidenceLedger.push(`Direct report: ${item.sourceName} (${item.link})`);
    }
  }

  const lensNames = cluster.distinctLenses.map((l) => EDITORIAL_LENS_LABELS[l]);
  const mechSummary =
    cluster.mechanisms.length > 0
      ? cluster.mechanisms.join(' and ')
      : 'public policy and institutional accountability';

  const leadStatements = cluster.items
    .slice(0, 3)
    .map((item) => `${item.sourceName} reports that ${stripLoadedRhetoric(item.summary || item.title)}`)
    .join(' ');

  const executiveSummary = stripLoadedRhetoric(
    `Across ${cluster.items.length} independent ${cluster.items.length === 1 ? 'report' : 'reports'} spanning ${lensNames.join(', ')}, verifiable filings center on ${mechSummary}. ${leadStatements}`,
  );

  const keyTakeaways: string[] = [
    `Evidence convergence: ${cluster.items.length} ${cluster.items.length === 1 ? 'outlet' : 'outlets'} (${lensNames.join(' · ')}) achieved an average factual rigor score of ${cluster.averageFactScore}/100.`,
    cluster.mechanisms.length > 0
      ? `Structural mechanism: ${cluster.mechanisms.join('; ')} links these developments across jurisdictions.`
      : 'Single-beat reporting: human editors should verify primary dockets before publication.',
  ];

  if (cluster.relatedBills.length > 0) {
    keyTakeaways.push(
      `Legislative linkage: directly intersects active UTP tracked legislation (${cluster.relatedBills.map((b) => `${b.number}: ${b.title}`).join('; ')}).`,
    );
  }

  if (cluster.patternBridges.length > 0) {
    keyTakeaways.push(
      `Latent cross-story pattern: ${cluster.patternBridges[0].rationale} -> "${cluster.patternBridges[0].targetHeadline}".`,
    );
  }

  const combinedOutput = [
    executiveSummary,
    ...keyPoints.map((k) => k.statement),
    ...keyTakeaways,
  ].join(' ');

  return {
    clusterKey: cluster.clusterKey,
    headline: stripLoadedRhetoric(cluster.headline),
    executiveSummary,
    keyPoints,
    primaryEvidenceLedger,
    keyTakeaways,
    neutralityAudit: {
      loadedTermCount: countLoadedTerms(combinedOutput),
      allPointsCited: keyPoints.every((k) => Boolean(k.sourceUrl && k.sourceName)),
      requiresHumanEditorialGate: true,
    },
  };
}
