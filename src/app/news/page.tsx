import React from 'react';
import { fetchIndependentNews } from '@/lib/news/rss';
import { listStoredBills } from '@/lib/civic/storedBills';
import { listPublishedEditorialArticles } from '@/lib/news/editorialStore';
import { listStories } from '@/lib/stories/store';
import type { StoryPage } from '@/lib/stories/types';
import { NewsFeedClient } from './NewsFeedClient';

export const revalidate = 300;

interface NewsPageProps {
  searchParams?: Promise<{ view?: string | string[]; topic?: string | string[]; q?: string | string[] }>;
}

function firstParam(val?: string | string[]): string | undefined {
  return Array.isArray(val) ? val[0] : val;
}

export default async function NewsPage({ searchParams }: NewsPageProps) {
  const resolved = searchParams ? await searchParams : undefined;
  const initialTopic = firstParam(resolved?.topic) ?? null;
  const initialView = firstParam(resolved?.view);
  const initialQuery = firstParam(resolved?.q) ?? '';

  const emptyStoryPage: StoryPage = { stories: [], nextCursor: null };

  const [storyPage, { items, activeSourceCount, failedSourceCount }, storedBills, publishedArticles] =
    await Promise.all([
      listStories({ topic: initialTopic, cursor: null, limit: 20 }).catch(() => emptyStoryPage),
      fetchIndependentNews().catch(() => ({ items: [], activeSourceCount: 0, failedSourceCount: 0 })),
      listStoredBills(20).catch(() => []),
      listPublishedEditorialArticles(10).catch(() => []),
    ]);

  return (
    <NewsFeedClient
      items={items}
      activeSourceCount={activeSourceCount}
      failedSourceCount={failedSourceCount}
      storedBills={storedBills}
      publishedArticles={publishedArticles}
      initialStories={storyPage.stories}
      initialNextCursor={storyPage.nextCursor}
      initialView={initialView === 'blindspot' ? 'blindspot' : 'today'}
      initialTopic={initialTopic}
      initialQuery={initialQuery}
    />
  );
}
