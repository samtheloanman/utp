import { describe, expect, it, vi, afterEach } from 'vitest';
import type { NewsItem } from './rss';
import {
  describeProvenance,
  buildJevDecisionQuestions,
  evaluateWithDecisionTransport,
  lookupGoogleClaimReviews,
} from './decisionModel';

describe('Story provenance, Jev/Kev transport and Google ClaimReview lookup', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('reports outlet, lens and source link only, with no score or citation guessed from the headline', () => {
    const item: NewsItem = {
      id: '1',
      title: "Iran's 10 demands, Trump's 2026 plan and the S-400 handover",
      summary: '',
      link: 'https://www.propublica.org/article/example',
      publishedAt: '2026-12-26T00:00:00.000Z',
      sourceId: 'propublica',
      sourceName: 'ProPublica',
      tier: 'nonprofit_investigative',
      region: 'US',
    };
    expect(describeProvenance(item)).toEqual({
      outlet: 'ProPublica',
      lens: 'center_investigative',
      lensLabel: 'Primary-Doc Investigative',
      sourceUrl: 'https://www.propublica.org/article/example',
    });
    expect(describeProvenance({ ...item, sourceId: 'not-registered' })).toMatchObject({ lens: null, lensLabel: null });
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
