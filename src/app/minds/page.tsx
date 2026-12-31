import React from 'react';
import { MindsArenaClient } from './MindsArenaClient';

interface MindsPageProps {
  searchParams?: Promise<{ topic?: string | string[] }>;
}

export default async function MindsPage({ searchParams }: MindsPageProps) {
  const resolved = searchParams ? await searchParams : undefined;
  const rawTopic = resolved?.topic;
  const initialTopicId = Array.isArray(rawTopic) ? rawTopic[0] : rawTopic;
  return <MindsArenaClient initialTopicId={initialTopicId} />;
}
