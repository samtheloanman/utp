import { describe, expect, it, vi, afterEach } from 'vitest';
import { NEWS_SOURCES } from './sources';
import {
  evaluateNewsItemFactuality,
  evaluateSourceReliability,
  buildJevDecisionQuestions,
  evaluateWithDecisionTransport,
  lookupGoogleClaimReviews,
} from './decisionModel';

describe('Fact-First Decision Model (MCDA + Kelly EV + Jev/Kev + Google ClaimReview)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('grades sources across left, right, libertarian, and global multipolar lenses on verifiable fact rigor without ideological bias', () => {
    const leftSrc = NEWS_SOURCES.find((s) => s.id === 'the-lever')!;
    const rightSrc = NEWS_SOURCES.find((s) => s.id === 'american-conservative')!;
    const libSrc = NEWS_SOURCES.find((s) => s.id === 'reason')!;
    const globalSrc = NEWS_SOURCES.find((s) => s.id === 'firstpost-yt')!;

    for (const src of [leftSrc, rightSrc, libSrc, globalSrc]) {
      const ev = evaluateSourceReliability(src);
      expect(ev.editorialLens).toBe(src.editorialLens);
      expect(ev.factScore).toBeGreaterThanOrEqual(65);
      expect(['verified_primary', 'fact_grounded']).toContain(ev.factTier);
      expect(ev.charterCitation.length).toBeGreaterThan(10);
      expect(ev.speculationDetected).toBe(false);
    }
  });

  it('elevates primary-document cited reporting and downgrades anonymous speculative clickbait via Kelly Expected Value', () => {
    const propublica = NEWS_SOURCES.find((s) => s.id === 'propublica')!;
    const grounded = evaluateNewsItemFactuality(
      {
        id: '1',
        title: 'GAO Audit Finds $1.4 Billion Cost Overrun Under H.R. 4820 Procurement Rules',
        summary:
          'According to the Government Accountability Office report GAO-26-104 (https://www.gao.gov/products/gao-26-104) released December 18, 2026, 14 defense contracts bypassed competitive bidding.',
        link: 'https://www.propublica.org/article/gao-audit-hr4820',
        publishedAt: '2026-12-26T00:00:00.000Z',
        sourceId: propublica.id,
        sourceName: propublica.name,
        tier: propublica.tier,
        region: propublica.region,
      },
      propublica,
    );

    expect(grounded.factTier).toBe('verified_primary');
    expect(grounded.kellyExpectedValue).toBeGreaterThan(0.25);
    expect(grounded.extractedCitations.some((c) => c.includes('H.R. 4820') || c.includes('gao.gov'))).toBe(true);

    const speculative = evaluateNewsItemFactuality(
      {
        id: '2',
        title: 'SHOCKING RUMOR: Secret Insiders Whisper About Massive Collapse Soon?!',
        summary:
          'Unconfirmed rumors and anonymous insiders allegedly claim something catastrophic might possibly happen next week, sources whisper.',
        link: 'https://example.org/rumor',
        publishedAt: '2026-12-26T00:00:00.000Z',
        sourceId: propublica.id,
        sourceName: propublica.name,
        tier: propublica.tier,
        region: propublica.region,
      },
      propublica,
    );

    expect(speculative.factTier).toBe('unverified_abstain');
    expect(speculative.kellyExpectedValue).toBeLessThanOrEqual(0);
    expect(speculative.speculationMarkers.length).toBeGreaterThan(0);
    expect(speculative.routingGate).toBe('human_review_required');
  });

  it('builds Jev/Kev typed questions with mandatory unverified_abstain choice and blocks PII/secret leakage off-box', async () => {
    const qs = buildJevDecisionQuestions();
    expect(qs.evidence_class.type).toBe('choice');
    expect(qs.evidence_class.criteria).toHaveProperty('unverified_abstain');
    expect(qs.cites_primary_record.type).toBe('noul');
    expect(qs.factual_rigor.type).toBe('score');

    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const blocked = await evaluateWithDecisionTransport(
      { headline: 'Leak test SSN 123-45-6789 and sk-or-v1-secretkey1234567890abcdef' },
      { apiKey: 'test-jev-key', endpointUrl: 'https://openrouter.ai/api/alpha/decisions' },
    );
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) {
      expect(blocked.reason).toBe('sensitive_input_refused');
    }
    expect(fetchSpy).not.toHaveBeenCalled();

    fetchSpy.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          model: 'typesafe/jev-1.14.0',
          answers: {
            cites_primary_record: 0.91,
            evidence_class: {
              choice: 'primary_documented',
              probabilities: {
                primary_documented: 0.86,
                secondary_attributed: 0.1,
                opinion_commentary: 0.02,
                unverified_abstain: 0.02,
              },
              confidence: 0.81,
            },
            factual_rigor: { score: 0.88 },
          },
        }),
        { status: 200 },
      ),
    );

    const live = await evaluateWithDecisionTransport(
      { headline: 'Senate Roll Call 312 passes semiconductor export audit amendment' },
      { apiKey: 'test-jev-key', endpointUrl: 'http://127.0.0.1:8090/v1/systemone' },
    );
    expect(live.ok).toBe(true);
    if (live.ok) {
      expect(live.evidenceClass).toBe('primary_documented');
      expect(live.citesPrimaryProbability).toBeCloseTo(0.91, 2);
      expect(live.confidence).toBeGreaterThan(0.75);
    }
  });

  it('queries Google Fact Check ClaimReview API with timeout and extracts verbatim publisher ratings', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          claims: [
            {
              text: 'Federal grid interconnection queue exceeded 2,500 GW in 2026.',
              claimReview: [
                {
                  publisher: { name: 'PolitiFact', site: 'politifact.com' },
                  url: 'https://www.politifact.com/factchecks/2026/dec/grid-queue/',
                  textualRating: 'True',
                  reviewDate: '2026-12-20T00:00:00Z',
                },
              ],
            },
          ],
        }),
        { status: 200 },
      ),
    );

    const reviews = await lookupGoogleClaimReviews('grid interconnection queue 2500 GW', {
      apiKey: 'test-google-key',
    });
    expect(reviews).toHaveLength(1);
    expect(reviews[0].textualRating).toBe('True');
    expect(reviews[0].publisherName).toBe('PolitiFact');
  });
});
