import { getSourceProfile } from '@/lib/bias-map';
import {
  SEEDED_HOSTED_DEBATES,
  type DebateCitationMeta,
  type DebateStanceSide,
  type HostedDebate,
  type HostedDebateArgument,
  type StanceTally,
} from '@/data/hostedDebates';

export type {
  DebateCitationMeta,
  DebateStanceSide,
  HostedDebate,
  HostedDebateArgument,
  StanceTally,
};

const VALID_CATEGORIES: ReadonlyArray<HostedDebate['category']> = [
  'AI Legislation',
  'Bitcoin & PQE',
  'Legislative Audit',
  'Cost of Living',
  'Global Governance',
];

const VALID_FORMATS: ReadonlyArray<HostedDebate['format']> = [
  'Oxford 3-Round',
  'Rapid Policy Clash',
  'Citizen Cross-Exam',
];

const VALID_SIDES: ReadonlyArray<DebateStanceSide> = ['for', 'against', 'synthesis'];

const PRIMARY_RECORD_SUFFIXES = [
  '.gov',
  '.gov.uk',
  '.gov.cn',
  '.europa.eu',
  '.coe.int',
  '.un.org',
  '.oecd.org',
  '.oecd.ai',
  '.who.int',
];

function stripMarkup(input: string): string {
  return input.replace(/<[^>]*>/g, '').replace(/[<>]/g, '').trim();
}

function parseHttpsUrl(raw: unknown): URL | null {
  if (typeof raw !== 'string') return null;
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:' ? parsed : null;
  } catch {
    return null;
  }
}

export function enrichCitationSource(httpsUrl: string): DebateCitationMeta {
  const parsed = parseHttpsUrl(httpsUrl);
  const domain = parsed ? parsed.hostname.toLowerCase().replace(/^www\./, '') : 'unknown';
  const isPrimary = PRIMARY_RECORD_SUFFIXES.some(
    (suffix) => domain === suffix.slice(1) || domain.endsWith(suffix),
  );

  if (isPrimary) {
    return {
      domain,
      sourceName: `${domain} (Primary Public Record)`,
      bias: 'center',
      factuality: 'very-high',
      isPrimaryRecord: true,
    };
  }

  const profile = getSourceProfile(httpsUrl);
  if (profile) {
    return {
      domain,
      sourceName: profile.name,
      bias: profile.bias,
      factuality: profile.factuality,
      isPrimaryRecord: false,
    };
  }

  return {
    domain,
    sourceName: domain,
    bias: 'unrated',
    factuality: 'unrated',
    isPrimaryRecord: false,
  };
}

export function getSeededHostedDebates(): HostedDebate[] {
  return SEEDED_HOSTED_DEBATES.map((d) => ({
    ...d,
    preTally: { ...d.preTally },
    postTally: { ...d.postTally },
    arguments: d.arguments.map((a) => ({ ...a, citation: { ...a.citation } })),
  }));
}

let activeDebatesState: HostedDebate[] = getSeededHostedDebates();
let stanceChoicesByVoter = new Map<string, 'for' | 'against' | 'unsure'>();

export function getActiveDebatesStore(): HostedDebate[] {
  return activeDebatesState;
}

export function setActiveDebatesStore(next: HostedDebate[]): void {
  activeDebatesState = next;
}

export function resetDebateArenaForTests(): void {
  activeDebatesState = getSeededHostedDebates();
  stanceChoicesByVoter = new Map();
}

export function buildCollisionFreeDebateId(title: string): string {
  const slugBase = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 42);
  const nonce = globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 8);
  return `${slugBase || 'debate'}-${nonce}`;
}

export function recordDebateStanceInMemory(
  debates: readonly HostedDebate[],
  debateId: string,
  phase: 'pre' | 'post',
  choice: 'for' | 'against' | 'unsure',
  voterKey: string,
): HostedDebate | null {
  const target = debates.find((d) => d.id === debateId);
  if (!target) return null;

  const dedupKey = `${debateId}:${phase}:${voterKey}`;
  const previousChoice = stanceChoicesByVoter.get(dedupKey);
  if (previousChoice === choice) {
    return target;
  }

  const baseTally = phase === 'pre' ? { ...target.preTally } : { ...target.postTally };
  if (previousChoice) {
    baseTally[previousChoice] = Math.max(0, baseTally[previousChoice] - 1);
  }
  baseTally[choice] += 1;
  stanceChoicesByVoter.set(dedupKey, choice);

  const updated: HostedDebate = {
    ...target,
    preTally: phase === 'pre' ? baseTally : { ...target.preTally },
    postTally: phase === 'post' ? baseTally : { ...target.postTally },
  };
  setActiveDebatesStore(debates.map((d) => (d.id === debateId ? updated : d)));
  return updated;
}

export interface ValidatedNewDebate {
  title: string;
  resolution: string;
  category: HostedDebate['category'];
  format: HostedDebate['format'];
  openingFor: string;
  openingForUrl: string;
  forSource: DebateCitationMeta;
  openingAgainst: string;
  openingAgainstUrl: string;
  againstSource: DebateCitationMeta;
}

export function validateNewDebateInput(
  raw: unknown,
): { ok: true; value: ValidatedNewDebate } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Request payload must be a JSON object' };
  }
  const b = raw as Record<string, unknown>;

  const title = typeof b.title === 'string' ? stripMarkup(b.title) : '';
  if (title.length < 8 || title.length > 160) {
    return { ok: false, error: 'Debate title must be between 8 and 160 characters' };
  }

  const resolution = typeof b.resolution === 'string' ? stripMarkup(b.resolution) : '';
  if (resolution.length < 15 || resolution.length > 400) {
    return { ok: false, error: 'Resolution statement must be between 15 and 400 characters' };
  }

  const category = VALID_CATEGORIES.includes(b.category as HostedDebate['category'])
    ? (b.category as HostedDebate['category'])
    : 'Global Governance';

  const format = VALID_FORMATS.includes(b.format as HostedDebate['format'])
    ? (b.format as HostedDebate['format'])
    : 'Oxford 3-Round';

  const openingFor = typeof b.openingFor === 'string' ? stripMarkup(b.openingFor) : '';
  const openingAgainst = typeof b.openingAgainst === 'string' ? stripMarkup(b.openingAgainst) : '';
  if (
    openingFor.length < 15 ||
    openingFor.length > 1000 ||
    openingAgainst.length < 15 ||
    openingAgainst.length > 1000
  ) {
    return { ok: false, error: 'Both Opening For and Opening Against claims require 15–1000 characters' };
  }

  const forUrl = parseHttpsUrl(b.openingForUrl);
  const againstUrl = parseHttpsUrl(b.openingAgainstUrl);
  if (!forUrl || !againstUrl) {
    return { ok: false, error: 'Both opening theses must link to a valid https:// primary source URL' };
  }

  return {
    ok: true,
    value: {
      title,
      resolution,
      category,
      format,
      openingFor,
      openingForUrl: forUrl.toString(),
      forSource: enrichCitationSource(forUrl.toString()),
      openingAgainst,
      openingAgainstUrl: againstUrl.toString(),
      againstSource: enrichCitationSource(againstUrl.toString()),
    },
  };
}

export interface ValidatedDebateArgument {
  debateId: string;
  side: DebateStanceSide;
  speaker: string;
  claim: string;
  sourceUrl: string;
  citation: DebateCitationMeta;
}

export function validateDebateArgumentInput(
  raw: unknown,
): { ok: true; value: ValidatedDebateArgument } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Request payload must be a JSON object' };
  }
  const b = raw as Record<string, unknown>;

  const debateId = typeof b.debateId === 'string' ? stripMarkup(b.debateId) : '';
  if (!debateId || debateId.length > 100) {
    return { ok: false, error: 'Valid debateId is required' };
  }

  if (!VALID_SIDES.includes(b.side as DebateStanceSide)) {
    return { ok: false, error: 'Side must be for, against, or synthesis' };
  }
  const side = b.side as DebateStanceSide;

  const speaker = typeof b.speaker === 'string' ? stripMarkup(b.speaker) : 'Civic Participant';
  const cleanSpeaker = speaker.length >= 2 && speaker.length <= 80 ? speaker : 'Civic Participant';

  const claim = typeof b.claim === 'string' ? stripMarkup(b.claim) : '';
  if (claim.length < 15 || claim.length > 1000) {
    return { ok: false, error: 'Cited argument claim must be between 15 and 1000 characters' };
  }

  const parsedUrl = parseHttpsUrl(b.sourceUrl);
  if (!parsedUrl) {
    return { ok: false, error: 'Every debate argument requires a valid https:// citation URL' };
  }

  return {
    ok: true,
    value: {
      debateId,
      side,
      speaker: cleanSpeaker,
      claim,
      sourceUrl: parsedUrl.toString(),
      citation: enrichCitationSource(parsedUrl.toString()),
    },
  };
}

export interface OpinionShiftSummary {
  preTotal: number;
  postTotal: number;
  preForPct: number;
  postForPct: number;
  preAgainstPct: number;
  postAgainstPct: number;
  netForDeltaPct: number;
  netAgainstDeltaPct: number;
  winner: 'for' | 'against' | 'tie';
}

export function computeOpinionShift(pre: StanceTally, post: StanceTally): OpinionShiftSummary {
  const preTotal = Math.max(0, pre.for) + Math.max(0, pre.against) + Math.max(0, pre.unsure);
  const postTotal = Math.max(0, post.for) + Math.max(0, post.against) + Math.max(0, post.unsure);

  const preForPct = preTotal > 0 ? Math.round((Math.max(0, pre.for) / preTotal) * 100) : 0;
  const postForPct = postTotal > 0 ? Math.round((Math.max(0, post.for) / postTotal) * 100) : 0;
  const preAgainstPct = preTotal > 0 ? Math.round((Math.max(0, pre.against) / preTotal) * 100) : 0;
  const postAgainstPct = postTotal > 0 ? Math.round((Math.max(0, post.against) / postTotal) * 100) : 0;

  const netForDeltaPct = postForPct - preForPct;
  const netAgainstDeltaPct = postAgainstPct - preAgainstPct;

  let winner: 'for' | 'against' | 'tie' = 'tie';
  if (netForDeltaPct > netAgainstDeltaPct) winner = 'for';
  else if (netAgainstDeltaPct > netForDeltaPct) winner = 'against';

  return {
    preTotal,
    postTotal,
    preForPct,
    postForPct,
    preAgainstPct,
    postAgainstPct,
    netForDeltaPct,
    netAgainstDeltaPct,
    winner,
  };
}
