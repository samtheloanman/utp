import { describe, expect, it } from 'vitest';
import {
  SPECTRUM_BANDS,
  computeSpectrumPollSummary,
  getSeededSpectrumPolls,
  recordSpectrumVote,
  validateSpectrumVoteInput,
} from './spectrumPolling';

describe('Community Left-Right Spectrum Meter & Bridging Consensus engine', () => {
  it('handles zero-vote polls without NaN or false skew alerts', () => {
    const summary = computeSpectrumPollSummary({
      id: 'empty-poll',
      topic: 'Global Governance',
      question: 'Test empty poll?',
      context: 'Empty boundary check',
      options: [
        {
          id: 'opt-a',
          label: 'Option A',
          byBand: { left: 0, 'center-left': 0, center: 0, 'center-right': 0, right: 0 },
        },
        {
          id: 'opt-b',
          label: 'Option B',
          byBand: { left: 0, 'center-left': 0, center: 0, 'center-right': 0, right: 0 },
        },
      ],
    });

    expect(summary.totalVoices).toBe(0);
    expect(summary.balanceIndex).toBe(0);
    expect(summary.isSkewed).toBe(false);
    expect(summary.bridgingOptionId).toBeNull();
    for (const opt of summary.options) {
      expect(opt.rawPct).toBe(0);
      expect(opt.balancedPct).toBe(0);
      expect(opt.bridgingScore).toBe(0);
    }
  });

  it('detects single-band echo-chamber skew and identifies under-sampled spectrum bands', () => {
    const summary = computeSpectrumPollSummary({
      id: 'skewed-poll',
      topic: 'Technology',
      question: 'Skewed sample poll?',
      context: 'Echo chamber detection test',
      options: [
        {
          id: 'opt-a',
          label: 'Polarized Choice',
          byBand: { left: 95, 'center-left': 5, center: 0, 'center-right': 0, right: 0 },
        },
        {
          id: 'opt-b',
          label: 'Alternative Choice',
          byBand: { left: 5, 'center-left': 0, center: 0, 'center-right': 0, right: 0 },
        },
      ],
    });

    expect(summary.isSkewed).toBe(true);
    expect(summary.balanceIndex).toBeLessThan(35);
    expect(summary.underSampledBands).toContain('center');
    expect(summary.underSampledBands).toContain('center-right');
    expect(summary.underSampledBands).toContain('right');
    expect(summary.bridgingOptionId).toBeNull();
  });

  it('surfaces cross-partisan bridging consensus and reweights over-sampled bands accurately', () => {
    // Raw tally favors opt-polar (130 vs 125) ONLY because 'left' has 200 voters while center & right have 25 each.
    // Equal-band reweighted tally and bridging consensus should identify opt-bridge!
    const summary = computeSpectrumPollSummary({
      id: 'bridge-poll',
      topic: 'Anti-Corruption',
      question: 'Which legislative reform should take priority?',
      context: 'Bridging vs raw volume test',
      options: [
        {
          id: 'opt-polar',
          label: 'Partisan Option',
          byBand: { left: 125, 'center-left': 3, center: 1, 'center-right': 1, right: 0 },
        },
        {
          id: 'opt-bridge',
          label: 'Single-Subject & Public Audit Mandate',
          byBand: { left: 75, 'center-left': 17, center: 24, 'center-right': 24, right: 25 },
        },
      ],
    });

    const polar = summary.options.find((o) => o.id === 'opt-polar')!;
    const bridge = summary.options.find((o) => o.id === 'opt-bridge')!;

    expect(SPECTRUM_BANDS).toHaveLength(5);
    expect(bridge.balancedPct).toBeGreaterThan(polar.balancedPct);
    expect(bridge.isBridgingConsensus).toBe(true);
    expect(summary.bridgingOptionId).toBe('opt-bridge');
  });

  it('validates and records spectrum votes on seeded global issues', () => {
    const polls = getSeededSpectrumPolls();
    expect(polls.length).toBeGreaterThanOrEqual(4);

    const invalid = validateSpectrumVoteInput({
      pollId: polls[0].id,
      optionId: polls[0].options[0].id,
      band: 'extreme-mars',
    });
    expect(invalid.ok).toBe(false);

    const valid = validateSpectrumVoteInput({
      pollId: polls[0].id,
      optionId: polls[0].options[0].id,
      band: 'center-right',
    });
    expect(valid.ok).toBe(true);

    if (valid.ok) {
      const before = polls[0].options[0].byBand['center-right'];
      const updated = recordSpectrumVote(polls, valid.value);
      const target = updated.find((p) => p.id === polls[0].id)!;
      expect(target.options[0].byBand['center-right']).toBe(before + 1);
    }
  });
});
