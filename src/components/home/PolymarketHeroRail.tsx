'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { HotTopicDto, StoryDto } from '@/lib/stories/types';
import { fmt, type Ballot } from '@/components/ui/Shared';
import { Icon } from '@/components/ui/icons';

interface PolymarketHeroRailProps {
  ballots: readonly Ballot[];
}

export function PolymarketHeroRail({ ballots }: PolymarketHeroRailProps) {
  const [stories, setStories] = useState<StoryDto[]>([]);
  const [hotTopics, setHotTopics] = useState<HotTopicDto[]>([]);
  const [storiesLoaded, setStoriesLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    const ctrl = new AbortController();

    fetch('/api/stories?limit=3', { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : { stories: [] }))
      .then((d: { stories?: StoryDto[] }) => {
        if (active && Array.isArray(d.stories)) setStories(d.stories.slice(0, 3));
      })
      .catch(() => {
        // Leave stories empty on offline/test fetch mocks that return ballots only
      })
      .finally(() => {
        if (active) setStoriesLoaded(true);
      });

    fetch('/api/topics/hot?window=7d', { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : { topics: [] }))
      .then((d: { topics?: HotTopicDto[] }) => {
        if (active && Array.isArray(d.topics)) setHotTopics(d.topics.slice(0, 5));
      })
      .catch(() => {
        // Fall back to real ballot tallies below
      });

    return () => {
      active = false;
      ctrl.abort();
    };
  }, []);

  const rankedTopics = useMemo(() => {
    if (hotTopics.length >= 5) return hotTopics.slice(0, 5);
    const seen = new Set(hotTopics.map((t) => t.id));
    const fromBallots: HotTopicDto[] = [...ballots]
      .map((b) => ({
        id: b.id,
        slug: null,
        title: b.title,
        category: b.category,
        voteCount: b.options.reduce((sum, o) => sum + o.vote_count, 0),
        commentCount: 0,
      }))
      .filter((b) => !seen.has(b.id))
      .sort((a, b) => b.voteCount - a.voteCount);

    return [...hotTopics, ...fromBallots].slice(0, 5);
  }, [hotTopics, ballots]);

  return (
    <aside className="pm-hero-rail" aria-label="Breaking news and hot topics">
      <div className="pm-rail-card">
        <div className="pm-rail-head">
          <Link href="/news" className="pm-rail-title">
            Breaking News <span aria-hidden="true">›</span>
          </Link>
          <span className="pm-rail-meta mono">Independent Wire</span>
        </div>

        {stories.length > 0 ? (
          <ol className="pm-rail-list">
            {stories.map((story, idx) => (
              <li key={story.id} className="pm-rail-row">
                <span className="pm-rail-rank mono">{idx + 1}</span>
                <div className="pm-rail-main">
                  <Link href={`/news/stories/${story.id}`} className="pm-rail-link">
                    {story.title}
                  </Link>
                  <span className="pm-rail-sub">
                    {story.sourceName}
                    {story.totalSources > 1 ? ` · ${story.totalSources} outlets` : ''}
                  </span>
                </div>
                <span className="pm-rail-stat mono">
                  {story.totalSources} {story.totalSources === 1 ? 'src' : 'srcs'}
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <div className="pm-rail-empty">
            <p>
              {storiesLoaded
                ? 'Compare multi-outlet reporting and raw excerpts in the Independent News Desk.'
                : 'Loading latest headlines…'}
            </p>
            <Link href="/news" className="pm-inline-cta">
              Open News Magazine →
            </Link>
          </div>
        )}
      </div>

      <div className="pm-rail-card">
        <div className="pm-rail-head">
          <Link href="/topics" className="pm-rail-title">
            Hot topics <span aria-hidden="true">›</span>
          </Link>
          <span className="pm-rail-meta mono">7d activity</span>
        </div>

        {rankedTopics.length > 0 ? (
          <ol className="pm-rail-list">
            {rankedTopics.map((topic, idx) => (
              <li key={topic.id} className="pm-rail-row">
                <span className="pm-rail-rank mono">{idx + 1}</span>
                <div className="pm-rail-main">
                  <Link href={`/issue/${topic.id}`} className="pm-rail-link">
                    {topic.title}
                  </Link>
                </div>
                <span className="pm-rail-stat mono">
                  {fmt(topic.voteCount)} {topic.voteCount === 1 ? 'vote' : 'votes'}
                  {topic.commentCount > 0 ? ` · ${topic.commentCount}c` : ''}
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="pm-rail-empty-note">No active topic tallies yet.</p>
        )}
      </div>

      <Link href="/topics" className="pm-explore-pill">
        <span>Explore all</span>
        <Icon name="arrowRight" size={14} stroke={2} />
      </Link>
    </aside>
  );
}
