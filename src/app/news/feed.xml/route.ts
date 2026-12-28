import { NextResponse } from 'next/server';
import { listPublishedEditorialArticles } from '@/lib/news/editorialStore';
import { buildSyndicationRssXml } from '@/lib/news/syndication';

export const revalidate = 300;

export async function GET() {
  const articles = await listPublishedEditorialArticles(30);
  const xml = buildSyndicationRssXml(articles, 'https://unitingthepeople.org');
  return new NextResponse(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/rss+xml; charset=utf-8',
      'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
    },
  });
}
