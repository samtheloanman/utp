import { describe, expect, it } from 'vitest';
import { NEWS_SOURCES } from './sources';
import type { NewsItem } from './rss';
import type { StoredBill } from '@/lib/civic/storedBills';
import { buildStoryClustersAndPatterns } from './patterns';
import { generateVerboseClusterDossier } from './analysis';
import { correlateOppositeViews } from './solutions';

function makeItem(
  sourceId: string,
  title: string,
  summary: string,
  link: string,
): NewsItem {
  const src = NEWS_SOURCES.find((s) => s.id === sourceId)!;
  return {
    id: `${sourceId}:${link}`,
    title,
    summary,
    link,
    publishedAt: '2026-12-26T12:00:00.000Z',
    sourceId: src.id,
    sourceName: src.name,
    tier: src.tier,
    region: src.region,
    format: src.format,
    editorialLens: src.editorialLens,
    fundingModel: src.fundingModel,
  };
}

const SAMPLE_ITEMS: NewsItem[] = [
  makeItem(
    'the-lever',
    'Data Center Power Contracts Drive 18% Residential Grid Rate Hike in Virginia and Ohio',
    'State utility commission dockets under H.R. 5120 show hyperscale AI data centers shifting $2.1 billion in transmission upgrade costs onto household ratepayers.',
    'https://www.levernews.com/data-center-grid-rates',
  ),
  makeItem(
    'american-conservative',
    'Permitting Bottlenecks and Baseload Retirements Strain Regional Electric Grids Under New AI Demand',
    'FERC reliability filings and PJM auction data indicate 14 GW of dispatchable nuclear and gas capacity retired faster than transmission permits under H.R. 5120 were approved.',
    'https://www.theamericanconservative.com/grid-baseload-ai-demand',
  ),
  makeItem(
    'firstpost-yt',
    'Global AI Compute Race Hits Electricity Grid Limits From US PJM Market to Asian Semiconductor Hubs',
    'Energy ministry statistics show sovereign semiconductor fabs and AI data centers now consume 9% of peak regional grid load, prompting dedicated industrial power tariffs.',
    'https://www.youtube.com/watch?v=gridCompute99',
  ),
  makeItem(
    'matt-stoller-big',
    'Transformer Supply Chain Monopoly Delays Municipal Utility Grid Upgrades by 36 Months',
    'Department of Energy procurement records show three consolidated equipment manufacturers control 82% of high-voltage grain-oriented steel transformers needed by electric utilities.',
    'https://www.thebignewsletter.com/transformer-grid-monopoly',
  ),
];

const SAMPLE_BILLS: StoredBill[] = [
  {
    id: '11111111-2222-3333-4444-555555555555',
    number: 'H.R. 5120',
    title: 'Grid Reliability and Industrial Ratepayer Protection Act',
    status: 'In Committee',
    sourceUrl: 'https://www.congress.gov/bill/119th-congress/house-bill/5120',
    updatedAt: '2026-12-24T00:00:00.000Z',
    place: 'United States',
    level: 'federal',
  },
];

describe('Cross-Story Pattern Discovery, Verbose Zero-Bias Analysis & Opposite-View Solution Synthesis', () => {
  it('clusters multi-perspective stories, detects cross-spectrum convergence, finds non-obvious supply-chain bridges, and links stored UTP bills', () => {
    const graph = buildStoryClustersAndPatterns(SAMPLE_ITEMS, SAMPLE_BILLS);
    expect(graph.clusters.length).toBeGreaterThanOrEqual(1);

    const primary = graph.clusters[0];
    expect(primary.items.length).toBeGreaterThanOrEqual(3);
    expect(primary.isCrossSpectrumConvergence).toBe(true);
    expect(primary.distinctLenses.length).toBeGreaterThanOrEqual(3);
    expect(primary.relatedBills.map((b) => b.number)).toContain('H.R. 5120');

    // Either transformer story joins the cluster via shared grid mechanism or links as a non-obvious pattern bridge
    const hasTransformerLink =
      primary.items.some((i) => i.sourceId === 'matt-stoller-big') ||
      primary.patternBridges.some((b) => b.sharedMechanisms.length > 0);
    expect(hasTransformerLink).toBe(true);
  });

  it('produces a verbose, spin-stripped research dossier with inline source citations and zero loaded language', () => {
    const graph = buildStoryClustersAndPatterns(SAMPLE_ITEMS, SAMPLE_BILLS);
    const dossier = generateVerboseClusterDossier(graph.clusters[0]);

    expect(dossier.executiveSummary.length).toBeGreaterThan(160);
    expect(dossier.keyPoints.length).toBeGreaterThanOrEqual(3);
    expect(dossier.keyTakeaways.length).toBeGreaterThanOrEqual(2);
    expect(dossier.primaryEvidenceLedger.length).toBeGreaterThanOrEqual(2);
    expect(dossier.neutralityAudit.loadedTermCount).toBe(0);
    expect(dossier.neutralityAudit.allPointsCited).toBe(true);
    for (const kp of dossier.keyPoints) {
      expect(kp.sourceUrl.startsWith('https://')).toBe(true);
      expect(kp.sourceName.length).toBeGreaterThan(2);
    }
  });

  it('correlates verifiable facts across opposing editorial lenses to synthesize non-partisan solutions, and refuses to invent fake quotes on single-lens clusters', () => {
    const graph = buildStoryClustersAndPatterns(SAMPLE_ITEMS, SAMPLE_BILLS);
    const synthesis = correlateOppositeViews(graph.clusters[0]);

    expect(synthesis.hasMultiLensComparison).toBe(true);
    expect(synthesis.sideA.facts.length).toBeGreaterThan(0);
    expect(synthesis.sideB.facts.length).toBeGreaterThan(0);
    expect(synthesis.sideA.lens).not.toBe(synthesis.sideB.lens);
    expect(synthesis.correlatedSharedFacts.length).toBeGreaterThan(0);
    expect(synthesis.candidateSolutions.length).toBeGreaterThanOrEqual(2);
    expect(synthesis.candidateSolutions[0].proposeHref).toContain('/propose?');

    // Single-lens honesty check: never fabricate an opposing view
    const singleCluster = buildStoryClustersAndPatterns([SAMPLE_ITEMS[0]], []).clusters[0];
    const singleSynthesis = correlateOppositeViews(singleCluster);
    expect(singleSynthesis.hasMultiLensComparison).toBe(false);
    expect(singleSynthesis.sideB.facts).toEqual([]);
    expect(singleSynthesis.statusNote).toMatch(/single-lens|awaiting contrasting/i);
  });
});
