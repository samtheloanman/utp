import {
  SEEDED_SPECTRUM_POLLS,
  SPECTRUM_BANDS,
  type SpectrumBand,
  type SpectrumBandMeta,
  type SpectrumPoll,
  type SpectrumPollOption,
} from '@/data/spectrumPolls';

export { SPECTRUM_BANDS };
export type { SpectrumBand, SpectrumBandMeta, SpectrumPoll, SpectrumPollOption };

export interface ComputedOptionSpectrum {
  id: string;
  label: string;
  rawVotes: number;
  rawPct: number;
  balancedPct: number;
  bandSharePct: Record<SpectrumBand, number>;
  bridgingScore: number;
  isBridgingConsensus: boolean;
}

export interface SpectrumPollSummary {
  id: string;
  topic: string;
  question: string;
  context: string;
  totalVoices: number;
  bandTotals: Record<SpectrumBand, number>;
  bandDistributionPct: Record<SpectrumBand, number>;
  balanceIndex: number;
  isSkewed: boolean;
  underSampledBands: SpectrumBand[];
  bridgingOptionId: string | null;
  options: ComputedOptionSpectrum[];
}

export interface ValidatedSpectrumVote {
  pollId: string;
  optionId: string;
  band: SpectrumBand;
}

const BAND_KEYS: readonly SpectrumBand[] = SPECTRUM_BANDS.map((b) => b.key);

export function getSeededSpectrumPolls(): SpectrumPoll[] {
  return SEEDED_SPECTRUM_POLLS.map((poll) => ({
    ...poll,
    options: poll.options.map((opt) => ({
      ...opt,
      byBand: { ...opt.byBand },
    })),
  }));
}

let activeSpectrumPollsState: SpectrumPoll[] = getSeededSpectrumPolls();
let spectrumVotesByVoter = new Map<string, { optionId: string; band: SpectrumBand }>();

export function getActiveSpectrumPollsStore(): SpectrumPoll[] {
  return activeSpectrumPollsState;
}

export function setActiveSpectrumPollsStore(next: SpectrumPoll[]): void {
  activeSpectrumPollsState = next;
}

export function resetSpectrumPollsForTests(): void {
  activeSpectrumPollsState = getSeededSpectrumPolls();
  spectrumVotesByVoter = new Map();
}

function computeNormalizedEntropy(bandTotals: Record<SpectrumBand, number>, totalVoices: number): number {
  if (totalVoices <= 0) return 0;
  let entropy = 0;
  for (const band of BAND_KEYS) {
    const p = bandTotals[band] / totalVoices;
    if (p > 0) {
      entropy -= p * Math.log(p);
    }
  }
  const maxEntropy = Math.log(BAND_KEYS.length);
  return maxEntropy > 0 ? Math.round((entropy / maxEntropy) * 100) : 0;
}

function computeOptionSpectrum(
  opt: SpectrumPollOption,
  bandTotals: Record<SpectrumBand, number>,
  activeBands: readonly SpectrumBand[],
  totalVoices: number,
  hasAllThreeMacroBlocs: boolean,
): ComputedOptionSpectrum {
  const rawVotes = BAND_KEYS.reduce((sum, b) => sum + Math.max(0, opt.byBand[b] ?? 0), 0);
  const rawPct = totalVoices > 0 ? Math.round((rawVotes / totalVoices) * 100) : 0;

  const bandSharePct: Record<SpectrumBand, number> = {
    left: 0,
    'center-left': 0,
    center: 0,
    'center-right': 0,
    right: 0,
  };

  let activeBandShareSum = 0;
  for (const band of BAND_KEYS) {
    const bt = bandTotals[band];
    const ov = Math.max(0, opt.byBand[band] ?? 0);
    const ratio = bt > 0 ? ov / bt : 0;
    bandSharePct[band] = Math.round(ratio * 100);
    if (bt > 0) activeBandShareSum += ratio;
  }

  const balancedPct =
    activeBands.length > 0 ? Math.round((activeBandShareSum / activeBands.length) * 100) : 0;

  const leftActive = (['left', 'center-left'] as const).filter((b) => bandTotals[b] > 0);
  const rightActive = (['center-right', 'right'] as const).filter((b) => bandTotals[b] > 0);

  const leftShare =
    leftActive.length > 0
      ? leftActive.reduce((s, b) => s + (opt.byBand[b] ?? 0) / bandTotals[b], 0) / leftActive.length
      : 0;
  const centerShare = bandTotals.center > 0 ? (opt.byBand.center ?? 0) / bandTotals.center : 0;
  const rightShare =
    rightActive.length > 0
      ? rightActive.reduce((s, b) => s + (opt.byBand[b] ?? 0) / bandTotals[b], 0) / rightActive.length
      : 0;

  const minBlocShare = hasAllThreeMacroBlocs ? Math.min(leftShare, centerShare, rightShare) : 0;
  const meanBlocShare = hasAllThreeMacroBlocs ? (leftShare + centerShare + rightShare) / 3 : 0;
  const bridgingScore = hasAllThreeMacroBlocs
    ? Math.round((minBlocShare * 0.65 + meanBlocShare * 0.35) * 100)
    : 0;

  const isBridgingConsensus =
    hasAllThreeMacroBlocs && leftShare >= 0.45 && centerShare >= 0.5 && rightShare >= 0.45;

  return {
    id: opt.id,
    label: opt.label,
    rawVotes,
    rawPct,
    balancedPct,
    bandSharePct,
    bridgingScore,
    isBridgingConsensus,
  };
}

export function computeSpectrumPollSummary(poll: SpectrumPoll): SpectrumPollSummary {
  const bandTotals: Record<SpectrumBand, number> = {
    left: 0,
    'center-left': 0,
    center: 0,
    'center-right': 0,
    right: 0,
  };

  for (const opt of poll.options) {
    for (const band of BAND_KEYS) {
      bandTotals[band] += Math.max(0, opt.byBand[band] ?? 0);
    }
  }

  const totalVoices = BAND_KEYS.reduce((sum, b) => sum + bandTotals[b], 0);
  const bandDistributionPct: Record<SpectrumBand, number> = {
    left: 0,
    'center-left': 0,
    center: 0,
    'center-right': 0,
    right: 0,
  };

  for (const band of BAND_KEYS) {
    bandDistributionPct[band] =
      totalVoices > 0 ? Math.round((bandTotals[band] / totalVoices) * 100) : 0;
  }

  const activeBands = BAND_KEYS.filter((b) => bandTotals[b] > 0);
  const balanceIndex = computeNormalizedEntropy(bandTotals, totalVoices);

  const underSampledBands =
    totalVoices >= 10
      ? BAND_KEYS.filter((b) => bandTotals[b] / totalVoices < 0.08)
      : [];

  const maxBandShare =
    totalVoices > 0 ? Math.max(...BAND_KEYS.map((b) => bandTotals[b] / totalVoices)) : 0;
  const isSkewed = totalVoices >= 10 && (maxBandShare > 0.48 || activeBands.length < 3);

  const leftWingTotal = bandTotals.left + bandTotals['center-left'];
  const rightWingTotal = bandTotals['center-right'] + bandTotals.right;
  const hasAllThreeMacroBlocs =
    leftWingTotal >= 3 && bandTotals.center >= 3 && rightWingTotal >= 3;

  const computedOptions = poll.options.map((opt) =>
    computeOptionSpectrum(opt, bandTotals, activeBands, totalVoices, hasAllThreeMacroBlocs),
  );

  const bestBridge = [...computedOptions]
    .filter((o) => o.isBridgingConsensus)
    .sort((a, b) => b.bridgingScore - a.bridgingScore)[0];

  return {
    id: poll.id,
    topic: poll.topic,
    question: poll.question,
    context: poll.context,
    totalVoices,
    bandTotals,
    bandDistributionPct,
    balanceIndex,
    isSkewed,
    underSampledBands,
    bridgingOptionId: bestBridge ? bestBridge.id : null,
    options: computedOptions,
  };
}

export function validateSpectrumVoteInput(
  raw: unknown,
  polls: readonly SpectrumPoll[] = SEEDED_SPECTRUM_POLLS,
): { ok: true; value: ValidatedSpectrumVote } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Payload must be a JSON object' };
  }
  const b = raw as Record<string, unknown>;
  const pollId = typeof b.pollId === 'string' ? b.pollId.trim() : '';
  const optionId = typeof b.optionId === 'string' ? b.optionId.trim() : '';
  const band = typeof b.band === 'string' ? (b.band.trim() as SpectrumBand) : ('' as SpectrumBand);

  if (!BAND_KEYS.includes(band)) {
    return {
      ok: false,
      error: 'Spectrum band must be left, center-left, center, center-right, or right',
    };
  }

  const poll = polls.find((p) => p.id === pollId);
  if (!poll) {
    return { ok: false, error: 'Unknown spectrum pollId' };
  }

  const option = poll.options.find((o) => o.id === optionId);
  if (!option) {
    return { ok: false, error: 'Unknown poll optionId' };
  }

  return {
    ok: true,
    value: { pollId, optionId, band },
  };
}

export function recordSpectrumVote(
  polls: readonly SpectrumPoll[],
  vote: ValidatedSpectrumVote,
  voterKey?: string,
): SpectrumPoll[] {
  const dedupKey = voterKey ? `${vote.pollId}:${voterKey}` : null;
  const previous = dedupKey ? spectrumVotesByVoter.get(dedupKey) : undefined;

  if (previous && previous.optionId === vote.optionId && previous.band === vote.band) {
    return [...polls];
  }
  if (dedupKey) {
    spectrumVotesByVoter.set(dedupKey, { optionId: vote.optionId, band: vote.band });
  }

  return polls.map((poll) => {
    if (poll.id !== vote.pollId) return poll;
    return {
      ...poll,
      options: poll.options.map((opt) => {
        const nextByBand = { ...opt.byBand };
        let touched = false;
        if (previous && opt.id === previous.optionId) {
          nextByBand[previous.band] = Math.max(0, (nextByBand[previous.band] ?? 0) - 1);
          touched = true;
        }
        if (opt.id === vote.optionId) {
          nextByBand[vote.band] = (nextByBand[vote.band] ?? 0) + 1;
          touched = true;
        }
        return touched ? { ...opt, byBand: nextByBand } : opt;
      }),
    };
  });
}
