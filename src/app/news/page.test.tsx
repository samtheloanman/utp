import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { NewsFeedClient } from './NewsFeedClient';
import type { NewsItem } from '@/lib/news/rss';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

const ITEMS: NewsItem[] = [
  {
    id: '1',
    title: 'Data Center Power Contracts Drive 18% Grid Rate Hike Under H.R. 5120',
    link: 'https://www.levernews.com/data-center-grid-rates',
    publishedAt: '2026-12-26T12:00:00.000Z',
    sourceId: 'the-lever',
    sourceName: 'The Lever',
    tier: 'nonprofit_investigative',
    region: 'US',
    summary: 'State utility commission dockets under H.R. 5120 show $2.1 billion in transmission upgrade costs.',
    format: 'rss',
    editorialLens: 'left_independent',
    fundingModel: 'subscriber_independent',
  },
  {
    id: '2',
    title: 'Permitting Bottlenecks Strain Regional Electric Grids Under New AI Demand',
    link: 'https://www.theamericanconservative.com/grid-baseload-ai-demand',
    publishedAt: '2026-12-26T11:30:00.000Z',
    sourceId: 'american-conservative',
    sourceName: 'The American Conservative',
    tier: 'independent',
    region: 'US',
    summary: 'FERC reliability filings under H.R. 5120 indicate 14 GW of baseload capacity retired ahead of permits.',
    format: 'rss',
    editorialLens: 'right_independent',
    fundingModel: 'nonprofit_independent',
  },
  {
    id: '3',
    title: 'Firstpost Vantage: Global AI Compute Race Hits Electricity Grid Limits',
    link: 'https://www.youtube.com/watch?v=gridCompute99',
    publishedAt: '2026-12-26T11:00:00.000Z',
    sourceId: 'firstpost-yt',
    sourceName: 'Firstpost',
    tier: 'video_journalism',
    region: 'India / Global',
    summary: 'Energy ministry statistics show semiconductor fabs and AI data centers consume 9% of peak grid load.',
    format: 'youtube',
    editorialLens: 'multipolar_global',
    fundingModel: 'independent_media',
    videoId: 'gridCompute99',
  },
  {
    id: '4',
    title: 'Al Jazeera State-Funded Broadcast on Regional Maritime Trade',
    link: 'https://www.aljazeera.com/news/maritime-trade',
    publishedAt: '2026-12-26T10:00:00.000Z',
    sourceId: 'al-jazeera',
    sourceName: 'Al Jazeera',
    tier: 'global',
    region: 'Middle East / Global',
    summary: 'Diplomatic maritime update.',
    format: 'rss',
    editorialLens: 'multipolar_global',
    fundingModel: 'public_state_funded',
  },
];

describe('NewsFeedClient — Multipolar Wire', () => {
  it('hides public/state-funded broadcasters by default, reveals them on toggle, filters YouTube video journalism, and shows no generated scores or groupings', () => {
    render(
      <NewsFeedClient
        items={ITEMS}
        activeSourceCount={4}
        failedSourceCount={0}
        storedBills={[]}
        publishedArticles={[]}
      />,
    );

    expect(screen.getAllByText(/Firstpost Vantage: Global AI Compute Race/i).length).toBeGreaterThan(0);
    // Public/state-funded is hidden by default in Pure Independent mode
    expect(screen.queryByText(/Al Jazeera State-Funded Broadcast/i)).toBeNull();

    // Toggle public/state-funded broadcasters on
    fireEvent.click(screen.getByRole('checkbox', { name: /include public \/ state-funded/i }));
    expect(screen.getAllByText(/Al Jazeera State-Funded Broadcast/i).length).toBeGreaterThan(0);

    // Filter to Video Journalism tab (Firstpost YouTube)
    fireEvent.click(screen.getByRole('tab', { name: /video journalism/i }));
    expect(screen.getAllByText(/Firstpost Vantage: Global AI Compute Race/i).length).toBeGreaterThan(0);

    // No generated grouping, score or "shared facts" may appear.
    expect(screen.queryByText(/Fact Rigor/i)).toBeNull();
    expect(screen.queryByText(/Cross-Story Patterns/i)).toBeNull();
    expect(screen.queryByRole('button', { name: /inspect full dossier/i })).toBeNull();
  });

  it('renders Apple News magazine grid with event deduplication, filter-before-dedup lens visibility, and empty-filter cursor pagination', async () => {
    const mkStory = (
      idx: number,
      eventId: string | null = null,
      overrides: Partial<{
        sourceId: string;
        sourceName: string;
        lens: 'left_independent' | 'right_independent';
        isBlindspot: boolean;
      }> = {},
    ) => ({
      id: `00000000-0000-4000-8000-${String(idx).padStart(12, '0')}`,
      eventId,
      url: `https://www.levernews.com/story-${idx}`,
      title: `Independent Magazine Dispatch ${idx}`,
      sourceId: overrides.sourceId ?? 'the-lever',
      sourceName: overrides.sourceName ?? 'The Lever',
      lens: overrides.lens ?? ('left_independent' as const),
      topicSlug: 'usa-grid-datacenter-tariffs',
      publishedAt: '2026-12-29T12:00:00.000Z',
      updatedAt: '2026-12-29T12:30:00.000Z',
      rawExcerpt: `Cited primary filing excerpt ${idx}.`,
      thumbnailUrl: null,
      commentCount: 4,
      totalSources: eventId ? 3 : 1,
      countsByLens: { left: 1, center: 1, right: 1, independent: 0 },
      isBlindspot: overrides.isBlindspot ?? false,
      outletsByLens: { left: [], center: [], right: [], independent: [] },
      rawExcerptsByLens: { left: [], center: [], right: [], independent: [] },
    });

    const initialStories = [
      mkStory(1, 'ev-shared'),
      // Same eventId from a Conservative Independent outlet — hidden in All view by dedup,
      // but MUST appear when filtering by Conservative Independent lens!
      mkStory(2, 'ev-shared', {
        sourceId: 'american-conservative',
        sourceName: 'The American Conservative',
        lens: 'right_independent',
      }),
      mkStory(3),
      mkStory(4),
      mkStory(5),
      mkStory(6),
      mkStory(7),
    ];

    global.fetch = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ stories: [mkStory(8, null, { isBlindspot: true })], nextCursor: null }),
    })) as unknown as typeof fetch;

    const { container } = render(
      <NewsFeedClient
        items={[]}
        activeSourceCount={12}
        failedSourceCount={0}
        initialStories={initialStories}
        initialNextCursor="2026-12-29T12:00:00.000Z|00000000-0000-4000-8000-000000000007"
      />,
    );

    // Bold UtP News masthead + Top Stories + Row 1 (3 vertical) + Row 2 (2 horizontal split) + stream (1)
    expect(screen.getByText('UtP News')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Top Stories' })).toBeTruthy();
    expect(container.querySelectorAll('.an-card-vertical')).toHaveLength(3);
    expect(container.querySelectorAll('.an-card-split')).toHaveLength(2);
    expect(container.querySelectorAll('.an-card-compact')).toHaveLength(1);

    // Event deduplication kept story 1 ("Compare 3 outlets") in All Perspectives view
    expect(screen.getByText('Independent Magazine Dispatch 1')).toBeTruthy();
    expect(screen.queryByText('Independent Magazine Dispatch 2')).toBeNull();
    expect(screen.getByText('Compare 3 outlets')).toBeTruthy();

    // Selecting Conservative Independent lens surfaces story 2 from the shared event
    fireEvent.click(screen.getByRole('button', { name: /Conservative Independent/i }));
    expect(screen.getByText('Independent Magazine Dispatch 2')).toBeTruthy();

    // Switching to Blindspot view matches 0 loaded stories on page 1, YET keeps "Load next 20 stories" accessible
    fireEvent.click(screen.getByRole('button', { name: /^Blindspot$/i }));
    expect(screen.getByText(/No multi-outlet blindspot stories detected/i)).toBeTruthy();
    const loadNextBtn = screen.getByRole('button', { name: 'Load next 20 stories' });
    expect(loadNextBtn).toBeTruthy();

    // Clicking "Load next 20 stories" from the empty filter state loads page 2's blindspot story
    fireEvent.click(screen.getByRole('button', { name: /All Perspectives/i }));
    fireEvent.click(loadNextBtn);
    expect(await screen.findByText('Independent Magazine Dispatch 8')).toBeTruthy();

    // Collapsible sidebar toggle
    const sidebarBtn = screen.getByRole('button', { name: /Hide Sidebar/i });
    fireEvent.click(sidebarBtn);
    expect(container.querySelector('.an-shell.sidebar-collapsed')).not.toBeNull();
  });
});
