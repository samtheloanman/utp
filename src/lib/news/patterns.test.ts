import { describe, expect, it } from 'vitest';
import { NEWS_SOURCES } from './sources';
import type { NewsItem } from './rss';
import { buildStoryClustersAndPatterns, singleStoryCluster, type StoryCluster } from './patterns';
import { generateVerboseClusterDossier } from './analysis';
import { correlateOppositeViews } from './solutions';

function makeItem(sourceId: string, title: string, minute = 0, summary = ''): NewsItem {
  const src = NEWS_SOURCES.find((s) => s.id === sourceId)!;
  return {
    id: `${sourceId}:${title}`,
    title,
    summary,
    link: `https://example.org/${sourceId}/${minute}`,
    publishedAt: new Date(Date.UTC(2026, 11, 30, 12, minute)).toISOString(),
    sourceId,
    sourceName: src.name,
    tier: src.tier,
    region: src.region,
    editorialLens: src.editorialLens,
  };
}

// Live headlines from 2026-12-30 that word-overlap matching wrongly put in one group.
const WRONGLY_GROUPED_HEADLINES: NewsItem[] = [
  makeItem('the-intercept', 'Pentagon Admits U.S. Troops in Cuba Were Living in Squalor Before Attack', 1),
  makeItem('antiwar-original', 'Vance’s Unanswered Letter and Why Iran Is Likely To Counter-Escalate', 3),
  makeItem('american-prospect', 'Best of 2026: Suzanne Gordon', 2),
  makeItem('american-prospect', 'Documenting Trump’s Deportations', 0),
];

describe('Story list', () => {
  it('returns real headlines newest first and does not group unrelated stories', () => {
    const { clusters, stories } = buildStoryClustersAndPatterns(WRONGLY_GROUPED_HEADLINES);
    expect(clusters).toEqual([]);
    expect(stories.map((s) => new Date(s.publishedAt).getUTCMinutes())).toEqual([3, 2, 1, 0]);
  });

  it('does not credit an unregistered source to the first registered outlet', () => {
    const unknown: NewsItem = { ...makeItem('propublica', 'Unknown desk'), sourceId: 'nope', editorialLens: undefined };
    const { lensDistribution } = buildStoryClustersAndPatterns([unknown, makeItem('propublica', 'Known desk')]);
    expect(lensDistribution.multipolar_global).toBe(0);
    expect(lensDistribution.center_investigative).toBe(1);
  });

  it('gives a story a stable key that fits the article slug limit', () => {
    const item = { ...makeItem('propublica', 'Title'), link: `https://www.example.org/${'long-path/'.repeat(40)}` };
    const { clusterKey } = singleStoryCluster(item);
    expect(clusterKey).toBe(singleStoryCluster({ ...item, title: 'Edited title' }).clusterKey);
    expect(clusterKey.length).toBeLessThanOrEqual(90);
  });
});

describe('Dossier and side-by-side excerpts', () => {
  const left = makeItem('the-lever', 'Left title', 0, 'Senator slams a “disastrous” grid deal.');
  const right = makeItem('american-conservative', 'Right title', 1, 'Permits lag behind retirements.');
  const pair: StoryCluster = { ...singleStoryCluster(left), items: [left, right] };

  it('quotes each outlet word for word and generates no takeaways', () => {
    const dossier = generateVerboseClusterDossier(pair);
    expect(dossier.keyPoints.map((k) => k.statement)).toEqual([left.summary, right.summary]);
    expect(dossier.executiveSummary).toContain('The Lever: “Senator slams a “disastrous” grid deal.”');
    expect(dossier.neutralityAudit.loadedTermCount).toBe(2);
    expect(dossier.keyTakeaways).toEqual([]);
  });

  it('shows both lenses without inventing shared facts or solutions', () => {
    const view = correlateOppositeViews(pair);
    expect(view.hasMultiLensComparison).toBe(true);
    expect(view.sideA.facts).toEqual([{ claim: left.summary, sourceName: left.sourceName, sourceUrl: left.link }]);
    expect(view.sideB.facts).toEqual([{ claim: right.summary, sourceName: right.sourceName, sourceUrl: right.link }]);
    expect(view.correlatedSharedFacts).toEqual([]);
    expect(view.candidateSolutions).toEqual([]);
  });

  it('leaves the other side empty when only one lens covers the story', () => {
    const view = correlateOppositeViews(singleStoryCluster(left));
    expect(view.hasMultiLensComparison).toBe(false);
    expect(view.sideB.facts).toEqual([]);
  });
});
