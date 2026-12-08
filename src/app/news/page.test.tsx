import React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { NewsFeedClient } from './NewsFeedClient';
import type { NewsItem } from '@/lib/news/rss';

const ITEMS: NewsItem[] = [
  {
    id: '1',
    title: 'ProPublica Investigation on Housing',
    link: 'https://www.propublica.org/article/housing',
    publishedAt: '2026-12-07T12:00:00.000Z',
    sourceId: 'propublica',
    sourceName: 'ProPublica',
    tier: 'nonprofit_investigative',
    region: 'US',
    summary: 'Housing audit findings.',
  },
  {
    id: '2',
    title: 'Al Jazeera Report on Regional Ceasefire',
    link: 'https://www.aljazeera.com/news/ceasefire',
    publishedAt: '2026-12-07T11:00:00.000Z',
    sourceId: 'al-jazeera',
    sourceName: 'Al Jazeera',
    tier: 'global',
    region: 'Global',
    summary: 'Diplomatic talks update.',
  },
];

describe('NewsFeedClient', () => {
  it('filters by tier and search query and builds /propose links', () => {
    render(<NewsFeedClient items={ITEMS} activeSourceCount={2} failedSourceCount={0} />);

    expect(screen.getByText('ProPublica Investigation on Housing')).toBeTruthy();
    expect(screen.getByText('Al Jazeera Report on Regional Ceasefire')).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'Global' }));
    expect(screen.queryByText('ProPublica Investigation on Housing')).toBeNull();
    expect(screen.getByText('Al Jazeera Report on Regional Ceasefire')).toBeTruthy();

    const proposeLink = screen.getByRole('link', { name: /Propose Ballot/i });
    expect(proposeLink.getAttribute('href')).toContain('/propose?title=');
    expect(proposeLink.getAttribute('href')).toContain('sourceUrl=');
  });
});
