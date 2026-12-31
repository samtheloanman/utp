import React from 'react';
import { fetchIndependentNews } from '@/lib/news/rss';
import { listStoredBills } from '@/lib/civic/storedBills';
import { listPublishedEditorialArticles } from '@/lib/news/editorialStore';
import { NewsFeedClient } from './NewsFeedClient';

export const revalidate = 600;

export default async function NewsPage() {
  const [{ items, activeSourceCount, failedSourceCount }, storedBills, publishedArticles] = await Promise.all([
    fetchIndependentNews(),
    listStoredBills(40),
    listPublishedEditorialArticles(10),
  ]);

  return (
    <NewsFeedClient
      items={items}
      activeSourceCount={activeSourceCount}
      failedSourceCount={failedSourceCount}
      storedBills={storedBills}
      publishedArticles={publishedArticles}
    />
  );
}
