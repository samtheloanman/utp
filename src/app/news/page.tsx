import React from 'react';
import { fetchIndependentNews } from '@/lib/news/rss';
import { NewsFeedClient } from './NewsFeedClient';

export const revalidate = 600;

export default async function NewsPage() {
  const { items, activeSourceCount, failedSourceCount } = await fetchIndependentNews();

  return (
    <NewsFeedClient
      items={items}
      activeSourceCount={activeSourceCount}
      failedSourceCount={failedSourceCount}
    />
  );
}
