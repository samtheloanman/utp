import type { StoredBill } from '@/lib/civic/storedBills';
import type { NewsItem } from './rss';
import { NEWS_SOURCES, type EditorialLens } from './sources';
import { evaluateNewsItemFactuality, type ItemFactEvaluation } from './decisionModel';

export interface PatternBridge {
  targetClusterKey: string;
  targetHeadline: string;
  sharedMechanisms: string[];
  sharedEntities: string[];
  rationale: string;
}

export interface StoryCluster {
  clusterKey: string;
  headline: string;
  mechanisms: string[];
  entities: string[];
  items: NewsItem[];
  evaluations: Record<string, ItemFactEvaluation>;
  distinctLenses: EditorialLens[];
  isCrossSpectrumConvergence: boolean;
  averageFactScore: number;
  relatedBills: StoredBill[];
  patternBridges: PatternBridge[];
}

export interface PatternGraphResult {
  clusters: StoryCluster[];
  lensDistribution: Record<EditorialLens, number>;
}

const STOPWORDS = new Set([
  'about', 'after', 'against', 'amid', 'also', 'another', 'around', 'because', 'before', 'between',
  'could', 'first', 'from', 'global', 'have', 'into', 'more', 'most', 'news', 'over', 'report',
  'reports', 'says', 'show', 'shows', 'state', 'states', 'their', 'there', 'these', 'this', 'under',
  'what', 'when', 'where', 'which', 'while', 'with', 'would', 'year', 'years', 'new', 'data',
]);

const MECHANISM_TAXONOMY: ReadonlyArray<{ slug: string; label: string; re: RegExp }> = [
  { slug: 'electric-grid-capacity', label: 'Electric Grid & Ratepayer Capacity', re: /\b(?:grid|transmission|utility|utilities|ratepayers?|baseload|transformer|pjm|ferc|electricity|kilowatt|megawatt|gw)\b/i },
  { slug: 'ai-compute-semiconductors', label: 'AI Compute & Semiconductor Supply Chain', re: /\b(?:semiconductors?|chips?|fabs?|data\s+centers?|hyperscale|compute|ai\s+models?|flop)\b/i },
  { slug: 'antitrust-market-concentration', label: 'Antitrust & Supply-Chain Concentration', re: /\b(?:monopoly|antitrust|consolidated|cartel|ftc|merger|procurement|price-fixing)\b/i },
  { slug: 'fiscal-monetary-trade', label: 'Monetary Settlement, Debt & Tariffs', re: /\b(?:tariffs?|central\s+bank|brics|treasury|deficit|appropriations|inflation|customs|sanctions)\b/i },
  { slug: 'war-powers-diplomacy', label: 'War Powers & Multipolar Diplomacy', re: /\b(?:ceasefire|pentagon|defense\s+contract|war\s+powers|treaty|nato|diplomatic|deployment)\b/i },
  { slug: 'civil-liberties-oversight', label: 'Civil Liberties, Surveillance & FOIA', re: /\b(?:surveillance|fourth\s+amendment|foia|whistleblower|censorship|warrantless|court\s+docket)\b/i },
  { slug: 'housing-municipal-finance', label: 'Housing, Zoning & Municipal Budgets', re: /\b(?:zoning|housing|rent|mortgage|municipal|transit|ordinance|property\s+tax)\b/i },
];

function extractTokens(text: string): string[] {
  const words = text
    .toLowerCase()
    .replace(/[^a-z0-9.\-\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !STOPWORDS.has(w));
  return [...new Set(words)];
}

function extractBillCodes(text: string): string[] {
  const matches = text.match(/\b(?:H\.?R\.?|S\.?|AB|SB|HB)\s*[-\s]?\d{1,5}\b/gi) ?? [];
  return [...new Set(matches.map((m) => m.toUpperCase().replace(/\s+/g, ' ').replace('-', ' ')))];
}

function extractMechanisms(text: string): string[] {
  return MECHANISM_TAXONOMY.filter(({ re }) => re.test(text)).map(({ label }) => label);
}

function overlapScore(
  aTokens: Set<string>,
  bTokens: Set<string>,
  aMechs: string[],
  bMechs: string[],
  aBills: string[],
  bBills: string[],
): number {
  let sharedBills = 0;
  for (const code of aBills) {
    if (bBills.includes(code)) sharedBills += 1;
  }
  let sharedMechs = 0;
  for (const m of aMechs) {
    if (bMechs.includes(m)) sharedMechs += 1;
  }
  let sharedWords = 0;
  for (const t of aTokens) {
    if (bTokens.has(t)) sharedWords += 1;
  }
  const unionSize = Math.max(1, aTokens.size + bTokens.size - sharedWords);
  const jaccard = sharedWords / unionSize;
  return sharedBills * 0.55 + sharedMechs * 0.22 + jaccard + (sharedWords >= 3 ? 0.18 : 0);
}

function slugifyClusterKey(headline: string, index: number): string {
  const base = headline
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 56);
  return `${base || 'cluster'}-${index + 1}`;
}

export function buildStoryClustersAndPatterns(
  items: readonly NewsItem[],
  storedBills: readonly StoredBill[] = [],
): PatternGraphResult {
  const sourceById = new Map(NEWS_SOURCES.map((s) => [s.id, s]));
  const lensDistribution: Record<EditorialLens, number> = {
    left_independent: 0,
    center_investigative: 0,
    right_independent: 0,
    libertarian: 0,
    cross_partisan_populist: 0,
    heterodox_independent: 0,
    multipolar_global: 0,
    non_aligned: 0,
  };

  const enriched = items.map((item) => {
    const src = sourceById.get(item.sourceId) ?? NEWS_SOURCES[0];
    const lens = item.editorialLens ?? src.editorialLens;
    lensDistribution[lens] = (lensDistribution[lens] ?? 0) + 1;
    const fullText = `${item.title} ${item.summary}`;
    return {
      item: { ...item, editorialLens: lens, format: item.format ?? src.format, fundingModel: item.fundingModel ?? src.fundingModel },
      evaluation: evaluateNewsItemFactuality(item, src),
      tokens: new Set(extractTokens(fullText)),
      mechanisms: extractMechanisms(fullText),
      billCodes: extractBillCodes(fullText),
    };
  });

  type WorkingCluster = {
    entries: typeof enriched;
    tokens: Set<string>;
    mechanisms: Set<string>;
    billCodes: Set<string>;
  };

  const working: WorkingCluster[] = [];

  for (const entry of enriched) {
    let bestIdx = -1;
    let bestScore = 0;
    for (let i = 0; i < working.length; i += 1) {
      const c = working[i];
      const score = overlapScore(
        entry.tokens,
        c.tokens,
        entry.mechanisms,
        [...c.mechanisms],
        entry.billCodes,
        [...c.billCodes],
      );
      if (score > bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }

    if (bestIdx >= 0 && bestScore >= 0.36) {
      const target = working[bestIdx];
      target.entries.push(entry);
      for (const t of entry.tokens) target.tokens.add(t);
      for (const m of entry.mechanisms) target.mechanisms.add(m);
      for (const b of entry.billCodes) target.billCodes.add(b);
    } else {
      working.push({
        entries: [entry],
        tokens: new Set(entry.tokens),
        mechanisms: new Set(entry.mechanisms),
        billCodes: new Set(entry.billCodes),
      });
    }
  }

  const clusters: StoryCluster[] = working.map((c, idx) => {
    const sortedEntries = [...c.entries].sort((a, b) => b.evaluation.factScore - a.evaluation.factScore);
    const lead = sortedEntries[0];
    const evaluations: Record<string, ItemFactEvaluation> = {};
    for (const e of sortedEntries) evaluations[e.item.id] = e.evaluation;

    const distinctLenses = [...new Set(sortedEntries.map((e) => e.item.editorialLens!))];
    const avgFact = Math.round(
      sortedEntries.reduce((sum, e) => sum + e.evaluation.factScore, 0) / Math.max(1, sortedEntries.length),
    );

    const normalizedBillCodes = [...c.billCodes];
    const relatedBills = storedBills.filter((bill) => {
      const normNum = bill.number.toUpperCase().replace(/\s+/g, ' ').replace('-', ' ');
      if (normalizedBillCodes.some((code) => normNum.includes(code) || code.includes(normNum))) return true;
      const billTokens = extractTokens(`${bill.title} ${bill.number}`);
      const shared = billTokens.filter((t) => c.tokens.has(t));
      return shared.length >= 3;
    });

    return {
      clusterKey: slugifyClusterKey(lead.item.title, idx),
      headline: lead.item.title,
      mechanisms: [...c.mechanisms],
      entities: [...normalizedBillCodes, ...[...c.tokens].slice(0, 8)],
      items: sortedEntries.map((e) => e.item),
      evaluations,
      distinctLenses,
      isCrossSpectrumConvergence: distinctLenses.length >= 2 && sortedEntries.length >= 2,
      averageFactScore: avgFact,
      relatedBills,
      patternBridges: [],
    };
  });

  // Compute non-obvious cross-cluster bridges (shared mechanisms or entities across separate clusters)
  for (let i = 0; i < clusters.length; i += 1) {
    for (let j = 0; j < clusters.length; j += 1) {
      if (i === j) continue;
      const sharedMechs = clusters[i].mechanisms.filter((m) => clusters[j].mechanisms.includes(m));
      const sharedEnts = clusters[i].entities.filter((e) => clusters[j].entities.includes(e));
      if (sharedMechs.length > 0 || sharedEnts.length >= 2) {
        clusters[i].patternBridges.push({
          targetClusterKey: clusters[j].clusterKey,
          targetHeadline: clusters[j].headline,
          sharedMechanisms: sharedMechs,
          sharedEntities: sharedEnts.slice(0, 4),
          rationale:
            sharedMechs.length > 0
              ? `Connected via ${sharedMechs.join(', ')}`
              : `Shared policy terms: ${sharedEnts.slice(0, 3).join(', ')}`,
        });
      }
    }
  }

  clusters.sort((a, b) => {
    if (b.items.length !== a.items.length) return b.items.length - a.items.length;
    return b.averageFactScore - a.averageFactScore;
  });

  return { clusters, lensDistribution };
}
