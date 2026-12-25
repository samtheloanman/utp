import { describe, expect, it } from 'vitest';
import {
  computeOpinionShift,
  enrichCitationSource,
  getSeededHostedDebates,
  validateDebateArgumentInput,
  validateNewDebateInput,
} from './debateArena';

describe('Hosted Debates Arena domain logic', () => {
  it('provides seeded flagship hosted debates on AI legislation, Bitcoin PQE/L2, and anti-corruption', () => {
    const debates = getSeededHostedDebates();
    expect(debates.length).toBeGreaterThanOrEqual(3);
    for (const debate of debates) {
      expect(debate.arguments.length).toBeGreaterThanOrEqual(2);
      for (const arg of debate.arguments) {
        expect(arg.sourceUrl.startsWith('https://')).toBe(true);
      }
    }
  });

  it('rejects uncited, non-https, or malformed new debate proposals and sanitizes markup', () => {
    const missingUrl = validateNewDebateInput({
      title: 'Should AI models require third-party audits?',
      resolution: 'Resolved: Frontier models above 10^25 FLOPs require pre-release safety audits.',
      category: 'AI Legislation',
      format: 'Oxford 3-Round',
      openingFor: 'Independent audits catch systemic bio and cyber capabilities early.',
      openingForUrl: 'http://insecure.example.com/doc',
      openingAgainst: 'Heavy pre-release licensing entrenches incumbents.',
      openingAgainstUrl: 'https://arxiv.org/abs/2401.00001',
    });
    expect(missingUrl.ok).toBe(false);

    const valid = validateNewDebateInput({
      title: '<b>Should Bitcoin adopt a PQE migration vault soft-fork?</b>',
      resolution: 'Resolved: Introduce NIST FIPS 204/205 hybrid witness commitments.',
      category: 'Bitcoin & PQE',
      format: 'Oxford 3-Round',
      openingFor: 'Exposed P2PK and Taproot keys face Shor key recovery risk.',
      openingForUrl: 'https://csrc.nist.gov/pubs/fips/204/final',
      openingAgainst: 'Premature L1 witness bloat increases node verification costs.',
      openingAgainstUrl: 'https://reuters.com/technology/bitcoin-quantum',
    });
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.value.title).not.toContain('<b>');
      expect(valid.value.forSource.isPrimaryRecord).toBe(true);
      expect(valid.value.againstSource.bias).toBe('center');
    }
  });

  it('validates debate arguments and blocks javascript: or missing citations', () => {
    const bad = validateDebateArgumentInput({
      debateId: 'ai-legislation-architecture',
      side: 'for',
      speaker: 'Policy Researcher',
      claim: 'Mandatory incident reporting reduces repeat failures.',
      sourceUrl: 'javascript:alert(1)',
    });
    expect(bad.ok).toBe(false);

    const good = validateDebateArgumentInput({
      debateId: 'ai-legislation-architecture',
      side: 'synthesis',
      speaker: 'Civic Auditor',
      claim: 'Pair open-weight research safe harbors with downstream high-risk deployment audits.',
      sourceUrl: 'https://www.nist.gov/itl/ai-risk-management-framework',
    });
    expect(good.ok).toBe(true);
  });

  it('computes before vs. after Oxford debate persuasion delta safely including zero votes', () => {
    const empty = computeOpinionShift(
      { for: 0, against: 0, unsure: 0 },
      { for: 0, against: 0, unsure: 0 },
    );
    expect(empty.netForDeltaPct).toBe(0);
    expect(empty.preTotal).toBe(0);
    expect(empty.postTotal).toBe(0);

    const shifted = computeOpinionShift(
      { for: 40, against: 40, unsure: 20 },
      { for: 58, against: 34, unsure: 8 },
    );
    expect(shifted.preForPct).toBe(40);
    expect(shifted.postForPct).toBe(58);
    expect(shifted.netForDeltaPct).toBe(18);
    expect(shifted.netAgainstDeltaPct).toBe(-6);
    expect(shifted.winner).toBe('for');
  });

  it('classifies official government/treaty domains as primary public records', () => {
    const gov = enrichCitationSource('https://www.gao.gov/products/gao-24-106214');
    expect(gov.isPrimaryRecord).toBe(true);
    expect(gov.factuality).toBe('very-high');
  });
});
