import React from 'react';
import {
  FEATURED_BIOGRAPHY_SHORTS,
  MANDATORY_SIMULATION_DISCLOSURE,
  MIND_DOMAINS,
  searchMinds,
} from '@/lib/minds/catalog';
import { DEBATE_TOPICS, simulateCitedDebate } from '@/lib/minds/debateEngine';
import { MindsArenaClient } from './MindsArenaClient';

interface MindsPageProps {
  searchParams?: Promise<{ topic?: string | string[] }>;
}

export default async function MindsPage({ searchParams }: MindsPageProps) {
  const resolved = searchParams ? await searchParams : undefined;
  const rawTopic = resolved?.topic;
  const initialTopicId = Array.isArray(rawTopic) ? rawTopic[0] : rawTopic;

  const startPreset =
    DEBATE_TOPICS.find((t) => t.id === initialTopicId) ?? DEBATE_TOPICS[0];

  // Hydrate the roster strictly on the server so the 14k-line catalog stays out of the client JS bundle.
  const roster = searchMinds({});
  const initialDebate = simulateCitedDebate({
    topicId: startPreset.id,
    mindSlugs: [...startPreset.suggestedSlugs],
  });

  return (
    <MindsArenaClient
      initialTopicId={startPreset.id}
      roster={roster}
      domains={MIND_DOMAINS}
      disclosure={MANDATORY_SIMULATION_DISCLOSURE}
      shorts={FEATURED_BIOGRAPHY_SHORTS}
      topics={DEBATE_TOPICS}
      initialDebate={initialDebate}
    />
  );
}
