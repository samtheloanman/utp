import { NextResponse } from 'next/server';
import { listPublishedEditorialArticles } from '@/lib/news/editorialStore';
import { buildSyndicationJsonFeed } from '@/lib/news/syndication';

export const revalidate = 300;

export async function GET() {
  const articles = await listPublishedEditorialArticles(30);
  const feed = buildSyndicationJsonFeed(articles, 'https://unitingthepeople.org');
  return NextResponse.json(feed, {
    status: 200,
    headers: {
      'Content-Type': 'application/feed+json; charset=utf-8',
      'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
    },
  });
}
