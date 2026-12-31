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

describe('NewsFeedClient — Multipolar Wire & Pattern Synthesis', () => {
  it('hides public/state-funded broadcasters by default, reveals them on toggle, filters YouTube video journalism, and opens verbose pattern + opposite-view solution dossiers', () => {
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

    // Expand verbose synthesis + opposite-view solution matrix on the top cross-spectrum cluster
    const expandBtn = screen.getAllByRole('button', { name: /inspect full dossier & solutions/i })[0];
    fireEvent.click(expandBtn);
    expect(screen.getByText(/Opposite-View Fact Correlation/i)).toBeTruthy();
    expect(screen.getByText(/Candidate Civic Solutions/i)).toBeTruthy();
  });
});
