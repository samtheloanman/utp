import type { NewsItem } from './rss';
import type { EditorialLens, FundingModel, NewsSource } from './sources';

export type FactTier =
  | 'verified_primary'
  | 'fact_grounded'
  | 'mixed_verify'
  | 'unverified_abstain';

export type RoutingGate = 'auto_eligible_for_dossier' | 'human_review_required';

export interface SourceReliabilityEvaluation {
  sourceId: string;
  sourceName: string;
  editorialLens: EditorialLens;
  fundingModel: FundingModel;
  charterCitation: string;
  factScore: number;
  factTier: FactTier;
  kellyExpectedValue: number;
  speculationDetected: boolean;
  decisionTransport: 'rules+mcda' | 'rules+jev' | 'rules+kev';
}

export interface ItemFactEvaluation {
  itemId: string;
  sourceId: string;
  editorialLens: EditorialLens;
  factScore: number;
  factTier: FactTier;
  kellyExpectedValue: number;
  extractedCitations: string[];
  speculationMarkers: string[];
  routingGate: RoutingGate;
}

export interface ClaimReviewMatch {
  claimText: string;
  publisherName: string;
  publisherSite: string;
  reviewUrl: string;
  textualRating: string;
  reviewDate: string | null;
}

const PRIMARY_CITATION_PATTERNS: ReadonlyArray<{ label: string; re: RegExp }> = [
  { label: 'bill', re: /\b(?:H\.?R\.?|S\.?|H\.?J\.?Res\.?|S\.?J\.?Res\.?|AB|SB|HB)\s*[-\s]?\d{1,5}\b/gi },
  { label: 'gov_url', re: /https?:\/\/[a-z0-9.-]+\.(?:gov|mil|int|edu)\/[^\s)"']*/gi },
  { label: 'agency_doc', re: /\b(?:GAO-\d{2}-\d+|FERC|FOIA|SEC\s+Form|Docket\s+No\.?|Roll\s+Call\s+\d+|Supreme\s+Court|Inspector\s+General|CBO|BLS|Census)\b/gi },
  { label: 'quantitative', re: /(?:\$\d+(?:\.\d+)?\s*(?:million|billion|trillion|M|B)\b|\b\d+(?:\.\d+)?%\b|\b\d+(?:,\d{3})+\b|\b\d+\s*(?:GW|MW|FLOP)\b)/gi },
];

const SPECULATION_PATTERNS: ReadonlyArray<{ marker: string; re: RegExp }> = [
  { marker: 'unconfirmed_rumor', re: /\b(?:unconfirmed\s+rumors?|rumored|whispers?\s+that|sources\s+whisper)\b/i },
  { marker: 'anonymous_speculation', re: /\b(?:secret\s+insiders?|anonymous\s+insiders?\s+allegedly|might\s+possibly\s+happen)\b/i },
  { marker: 'sensational_clickbait', re: /\b(?:SHOCKING|BOMBSHELL|DESTROYS|OBLITERATES|MASSIVE\s+COLLAPSE\s+SOON)\b/ },
  { marker: 'excessive_punctuation', re: /\?!|\?\?+|!!+/ },
];

const SENSITIVE_PII_PATTERNS: ReadonlyArray<{ kind: string; re: RegExp }> = [
  { kind: 'ssn', re: /\b\d{3}-\d{2}-\d{4}\b/ },
  { kind: 'card', re: /\b(?:\d[ -]?){15,19}\b/ },
  { kind: 'api_key', re: /\b(?:sk|pk|rk|nvapi|sk-or|ghp|gho|xox[abp])[-_][A-Za-z0-9_-]{16,}/ },
  { kind: 'private_key', re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { kind: 'bearer', re: /\bbearer\s+[A-Za-z0-9._-]{20,}/i },
];

/**
 * Kelly Expected Value with asymmetric 2:1 penalty against unverified claims.
 * Returns a value in [-1, 1]; <= 0 forces abstention / human verification.
 */
export function computeKellyExpectedValue(probabilityVerifiable: number, falsePositivePenalty = 2): number {
  const p = Math.min(1, Math.max(0, probabilityVerifiable));
  const raw = p - (1 - p) * falsePositivePenalty;
  return Number(Math.max(-1, Math.min(1, raw)).toFixed(4));
}

function classifyFactTier(score: number, kev: number, speculationCount: number): FactTier {
  if (speculationCount >= 2 || kev <= 0 || score < 50) return 'unverified_abstain';
  if (score >= 82 && speculationCount === 0) return 'verified_primary';
  if (score >= 65 && speculationCount === 0) return 'fact_grounded';
  return 'mixed_verify';
}

export function evaluateSourceReliability(source: NewsSource): SourceReliabilityEvaluation {
  let score = 40;
  if (source.hasCorrectionPolicy) score += 20;
  if (source.hasOwnershipDisclosure) score += 20;
  if (source.primaryEvidenceFocus) score += 15;
  if (source.fundingModel === 'nonprofit_independent' || source.fundingModel === 'subscriber_independent') {
    score += 5;
  }
  const clamped = Math.min(100, Math.max(0, score));
  const kev = computeKellyExpectedValue(clamped / 100, 1.4);
  return {
    sourceId: source.id,
    sourceName: source.name,
    editorialLens: source.editorialLens,
    fundingModel: source.fundingModel,
    charterCitation: `${source.siteUrl} — ${source.charterSummary}`,
    factScore: clamped,
    factTier: classifyFactTier(clamped, kev, 0),
    kellyExpectedValue: kev,
    speculationDetected: false,
    decisionTransport: 'rules+mcda',
  };
}

export function evaluateNewsItemFactuality(item: NewsItem, source: NewsSource): ItemFactEvaluation {
  const base = evaluateSourceReliability(source);
  const text = `${item.title} ${item.summary}`;

  const extractedCitations: string[] = [];
  for (const { re } of PRIMARY_CITATION_PATTERNS) {
    const matches = text.match(re) ?? [];
    for (const m of matches) {
      const clean = m.trim();
      if (clean && !extractedCitations.includes(clean)) extractedCitations.push(clean);
    }
  }

  const speculationMarkers: string[] = [];
  for (const { marker, re } of SPECULATION_PATTERNS) {
    if (re.test(text)) speculationMarkers.push(marker);
  }

  const evidenceBonus = Math.min(25, extractedCitations.length * 9);
  const speculationPenalty = speculationMarkers.length * 28;
  const rawScore = Math.round(base.factScore * 0.78 + evidenceBonus - speculationPenalty);
  const factScore = Math.min(100, Math.max(0, rawScore));
  const kev = computeKellyExpectedValue(factScore / 100, 1.6);
  const factTier = classifyFactTier(factScore, kev, speculationMarkers.length);

  return {
    itemId: item.id,
    sourceId: source.id,
    editorialLens: source.editorialLens,
    factScore,
    factTier,
    kellyExpectedValue: kev,
    extractedCitations,
    speculationMarkers,
    routingGate: factTier === 'unverified_abstain' || factTier === 'mixed_verify'
      ? 'human_review_required'
      : 'auto_eligible_for_dossier',
  };
}

export interface JevQuestionMap {
  cites_primary_record: { type: 'noul'; instructions: string };
  evidence_class: {
    type: 'choice';
    instructions: string;
    criteria: Record<
      'primary_documented' | 'secondary_attributed' | 'opinion_commentary' | 'unverified_abstain',
      string
    >;
  };
  factual_rigor: { type: 'score'; instructions: string; criteria: string[] };
}

export function buildJevDecisionQuestions(): JevQuestionMap {
  return {
    cites_primary_record: {
      type: 'noul',
      instructions:
        'The text cites verifiable primary records such as legislation, court filings, official data releases, or named institutional reports.',
    },
    evidence_class: {
      type: 'choice',
      instructions: 'Classify the evidentiary basis of this report based strictly on stated facts, never speculation.',
      criteria: {
        primary_documented: 'Directly cites primary documents, public filings, statutory text, or empirical datasets.',
        secondary_attributed: 'Attributes factual claims to named on-record officials, witnesses, or institutions.',
        opinion_commentary: 'Primarily editorial argument, value judgment, or policy prescription.',
        unverified_abstain: 'Insufficient verifiable evidence, anonymous rumors, or ambiguous sourcing — abstain.',
      },
    },
    factual_rigor: {
      type: 'score',
      instructions: 'Rate verifiable factual density versus unverified rhetoric.',
      criteria: [
        'Unverified rumors or loaded emotional speculation with no named evidence',
        'General news summary with partial attribution',
        'Specific attributed claims with verifiable dates or numbers',
        'Direct primary-document, statutory, or dataset verification',
      ],
    },
  };
}

export type DecisionTransportResult =
  | {
      ok: true;
      model: string;
      citesPrimaryProbability: number;
      evidenceClass: 'primary_documented' | 'secondary_attributed' | 'opinion_commentary' | 'unverified_abstain';
      confidence: number;
      rigorScore: number;
    }
  | { ok: false; reason: 'sensitive_input_refused' | 'missing_credentials' | 'transport_error'; detail?: string };

export async function evaluateWithDecisionTransport(
  state: Record<string, unknown>,
  config: { apiKey?: string; endpointUrl?: string; model?: string; timeoutMs?: number } = {},
): Promise<DecisionTransportResult> {
  const serialized = JSON.stringify(state);
  const piiHits = SENSITIVE_PII_PATTERNS.filter(({ re }) => re.test(serialized)).map(({ kind }) => kind);
  if (piiHits.length > 0) {
    return { ok: false, reason: 'sensitive_input_refused', detail: piiHits.join(',') };
  }

  const endpointUrl =
    config.endpointUrl ??
    process.env.KEV_BASE_URL ??
    (process.env.JEV_OPENROUTER_API_KEY ? 'https://openrouter.ai/api/alpha/decisions' : '');
  const apiKey = config.apiKey ?? process.env.JEV_OPENROUTER_API_KEY ?? '';

  if (!endpointUrl || (!apiKey && endpointUrl.includes('openrouter.ai'))) {
    return { ok: false, reason: 'missing_credentials' };
  }

  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

    const res = await fetch(endpointUrl, {
      method: 'POST',
      headers,
      signal: AbortSignal.timeout(config.timeoutMs ?? 6000),
      body: JSON.stringify({
        model: config.model ?? '~typesafe/jev-latest',
        state,
        questions: buildJevDecisionQuestions(),
      }),
    });
    if (!res.ok) return { ok: false, reason: 'transport_error', detail: `HTTP ${res.status}` };

    const body = (await res.json()) as {
      model?: string;
      answers?: {
        cites_primary_record?: number;
        evidence_class?: {
          choice?: string;
          confidence?: number;
        };
        factual_rigor?: { score?: number };
      };
    };

    const rawChoice = body.answers?.evidence_class?.choice;
    const evidenceClass =
      rawChoice === 'primary_documented' ||
      rawChoice === 'secondary_attributed' ||
      rawChoice === 'opinion_commentary'
        ? rawChoice
        : 'unverified_abstain';

    return {
      ok: true,
      model: body.model ?? '~typesafe/jev-latest',
      citesPrimaryProbability: Number(body.answers?.cites_primary_record ?? 0),
      evidenceClass,
      confidence: Number(body.answers?.evidence_class?.confidence ?? 0),
      rigorScore: Number(body.answers?.factual_rigor?.score ?? 0),
    };
  } catch (e) {
    return { ok: false, reason: 'transport_error', detail: e instanceof Error ? e.message : 'network error' };
  }
}

export async function lookupGoogleClaimReviews(
  query: string,
  config: { apiKey?: string; timeoutMs?: number } = {},
): Promise<ClaimReviewMatch[]> {
  const apiKey = config.apiKey ?? process.env.GOOGLE_FACTCHECK_API_KEY ?? '';
  if (!apiKey || !query.trim()) return [];

  try {
    const params = new URLSearchParams({
      key: apiKey,
      query: query.trim().slice(0, 200),
      languageCode: 'en',
      pageSize: '5',
    });
    const res = await fetch(`https://factchecktools.googleapis.com/v1alpha1/claims:search?${params}`, {
      signal: AbortSignal.timeout(config.timeoutMs ?? 4500),
    });
    if (!res.ok) return [];

    const data = (await res.json()) as {
      claims?: Array<{
        text?: string;
        claimReview?: Array<{
          publisher?: { name?: string; site?: string };
          url?: string;
          textualRating?: string;
          reviewDate?: string;
        }>;
      }>;
    };

    const matches: ClaimReviewMatch[] = [];
    for (const claim of data.claims ?? []) {
      for (const rev of claim.claimReview ?? []) {
        if (!rev.url || !rev.textualRating) continue;
        matches.push({
          claimText: claim.text ?? query,
          publisherName: rev.publisher?.name ?? 'Fact Check Publisher',
          publisherSite: rev.publisher?.site ?? '',
          reviewUrl: rev.url,
          textualRating: rev.textualRating,
          reviewDate: rev.reviewDate ?? null,
        });
      }
    }
    return matches;
  } catch {
    return [];
  }
}
