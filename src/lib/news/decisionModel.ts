import type { NewsItem } from './rss';
import { EDITORIAL_LENS_LABELS, NEWS_SOURCES, type EditorialLens } from './sources';

/** What we can state about a story without judging it: who published it, their disclosed lens, and the link. */
export interface StoryProvenance {
  outlet: string;
  lens: EditorialLens | null;
  lensLabel: string | null;
  sourceUrl: string;
}

const SOURCE_BY_ID = new Map(NEWS_SOURCES.map((s) => [s.id, s]));

export function describeProvenance(item: NewsItem): StoryProvenance {
  const lens = item.editorialLens ?? SOURCE_BY_ID.get(item.sourceId)?.editorialLens ?? null;
  return {
    outlet: item.sourceName,
    lens,
    lensLabel: lens ? EDITORIAL_LENS_LABELS[lens] : null,
    sourceUrl: item.link,
  };
}

export interface ClaimReviewMatch {
  claimText: string;
  publisherName: string;
  publisherSite: string;
  reviewUrl: string;
  textualRating: string;
  reviewDate: string | null;
}

const SENSITIVE_PII_PATTERNS: ReadonlyArray<{ kind: string; re: RegExp }> = [
  { kind: 'ssn', re: /\b\d{3}-\d{2}-\d{4}\b/ },
  { kind: 'card', re: /\b(?:\d[ -]?){15,19}\b/ },
  { kind: 'api_key', re: /\b(?:sk|pk|rk|nvapi|sk-or|ghp|gho|xox[abp])[-_][A-Za-z0-9_-]{16,}/ },
  { kind: 'private_key', re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { kind: 'bearer', re: /\bbearer\s+[A-Za-z0-9._-]{20,}/i },
];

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
