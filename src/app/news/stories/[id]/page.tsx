import React from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { UUID_RE } from '@/lib/api/social';
import { getStory, StoryQueryError } from '@/lib/stories/store';
import { TopBar } from '@/components/ui/Shared';
import { StoryDetailClient } from '@/components/news/StoryDetailClient';

export const revalidate = 60;

interface StoryPageProps {
  params: Promise<{ id: string }>;
}

export default async function StoryDetailPage({ params }: StoryPageProps) {
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();

  try {
    const story = await getStory(id);
    if (!story) notFound();
    return <StoryDetailClient story={story} />;
  } catch (err) {
    if (err instanceof StoryQueryError) {
      return (
        <div className="app">
          <TopBar />
          <main className="wrap empty">
            <h1>Story coverage temporarily unavailable</h1>
            <p>Unable to reach the stories store right now. Please try again shortly.</p>
            <Link href="/news" className="btn btn-primary btn-sm">
              ← Return to News Magazine
            </Link>
          </main>
        </div>
      );
    }
    throw err;
  }
}
