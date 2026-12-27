'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  EIGHT_TARGET_REGIONS,
  REGIONAL_PRIORITY_TOPICS,
  type RegionalPriorityTopic,
  type TargetRegionKey,
} from '@/data/regionalPriorityTopics';
import { NEWS_SOURCES } from '@/lib/news/sources';
import type { NewsItem } from '@/lib/news/rss';
import { buildRecreatedThumbnailUrl } from '@/lib/news/thumbnails';

interface RegionalTopicsExplorerProps {
  topics?: readonly RegionalPriorityTopic[];
  newsItems?: readonly NewsItem[];
  compact?: boolean;
}

function matchRelatedStories(topic: RegionalPriorityTopic, items: readonly NewsItem[]): NewsItem[] {
  const preferredSources = new Set(topic.regionalSourceIds);
  // Whole words (plural allowed), so "power" does not match "powerful".
  const patterns = topic.keywords.map(
    (k) => new RegExp(`\\b${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:s|es)?\\b`, 'i'),
  );

  // Only the desks the card names; a keyword from any other desk is usually another country's story.
  const scored = items
    .filter((item) => preferredSources.has(item.sourceId))
    .map((item) => {
      const hay = `${item.title} ${item.summary}`;
      return { item, score: patterns.filter((re) => re.test(hay)).length };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score);

  return scored.slice(0, 3).map((s) => s.item);
}

export function RegionalTopicsExplorer({
  topics = REGIONAL_PRIORITY_TOPICS,
  newsItems = [],
  compact = false,
}: RegionalTopicsExplorerProps) {
  const [region, setRegion] = useState<'all' | TargetRegionKey>('all');
  const [cohort, setCohort] = useState<'global' | 'in_country' | 'displaced_diaspora'>('global');
  const [selectedOptions, setSelectedOptions] = useState<Record<string, string>>({});
  const [voteFeedback, setVoteFeedback] = useState<Record<string, string>>({});

  const sourceMap = useMemo(() => new Map(NEWS_SOURCES.map((s) => [s.id, s])), []);

  const visibleTopics = useMemo(() => {
    const filtered = region === 'all' ? [...topics] : topics.filter((t) => t.regionKey === region);
    return compact && region === 'all' ? filtered.slice(0, 8) : filtered;
  }, [topics, region, compact]);

  const castRegionalVote = async (topicId: string, optionId: string) => {
    setSelectedOptions((prev) => ({ ...prev, [topicId]: optionId }));
    try {
      const res = await fetch('/api/ballot/vote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ballotId: topicId, optionId, cohort }),
      });
      if (res.status === 401) {
        setVoteFeedback((prev) => ({
          ...prev,
          [topicId]: 'Sign in to record your cohort vote on the public ledger.',
        }));
        return;
      }
      if (!res.ok) {
        setVoteFeedback((prev) => ({
          ...prev,
          [topicId]: 'Ballot vote pending database seed — open full ballot or propose follow-up.',
        }));
        return;
      }
      setVoteFeedback((prev) => ({ ...prev, [topicId]: `Recorded (${cohort.replace('_', ' ')}) vote.` }));
    } catch {
      setVoteFeedback((prev) => ({ ...prev, [topicId]: 'Network offline — choice highlighted locally.' }));
    }
  };

  return (
    <section
      aria-label="8-Country 24-Topic Civic & Geopolitical Hubs"
      style={{
        marginBottom: '2rem',
        padding: '1.35rem',
        background: 'var(--surface)',
        border: '1px solid var(--border-2)',
        borderRadius: 'var(--r-md, 13px)',
      }}
    >
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'baseline',
          gap: '0.75rem',
          marginBottom: '0.9rem',
        }}
      >
        <div>
          <h2 style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--ink)', margin: '0 0 0.25rem' }}>
            Global Regional Priority Hubs ({topics.length} priority topics across 8 countries)
          </h2>
          <p style={{ fontSize: '0.86rem', color: 'var(--ink-soft)', margin: 0 }}>
            Balanced, primary-record-grounded solution ballots across USA, China, Ukraine, Russia, India, Iran,
            Palestine, and Israel — cross-linked with independent regional desks.
          </p>
        </div>

        <label style={{ fontSize: '0.82rem', color: 'var(--ink-soft)', fontWeight: 600 }}>
          Voter Cohort:{' '}
          <select
            aria-label="Select voter perspective cohort"
            value={cohort}
            onChange={(e) => setCohort(e.target.value as 'global' | 'in_country' | 'displaced_diaspora')}
            style={{
              marginLeft: '0.35rem',
              padding: '0.3rem 0.55rem',
              borderRadius: 'var(--r-sm, 9px)',
              border: '1px solid var(--border-2)',
              background: 'var(--surface-2)',
              color: 'var(--ink)',
            }}
          >
            <option value="global">Global Observer</option>
            <option value="in_country">In-Country Resident</option>
            <option value="displaced_diaspora">Displaced / Diaspora</option>
          </select>
        </label>
      </div>

      <div
        role="tablist"
        aria-label="Filter priority topics by country or region"
        style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', marginBottom: '1.15rem' }}
      >
        <button
          type="button"
          role="tab"
          aria-selected={region === 'all'}
          onClick={() => setRegion('all')}
          style={{
            padding: '0.38rem 0.8rem',
            borderRadius: 'var(--r-pill, 999px)',
            border: '1px solid var(--border-2)',
            background: region === 'all' ? 'var(--primary-deep)' : 'var(--surface-2)',
            color: region === 'all' ? 'var(--surface)' : 'var(--ink)',
            fontSize: '0.82rem',
            fontWeight: 700,
            cursor: 'pointer',
          }}
        >
          All 8 Regions ({topics.length})
        </button>
        {EIGHT_TARGET_REGIONS.map((reg) => {
          const count = topics.filter((t) => t.regionKey === reg.key).length;
          const active = region === reg.key;
          return (
            <button
              key={reg.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setRegion(reg.key)}
              style={{
                padding: '0.38rem 0.8rem',
                borderRadius: 'var(--r-pill, 999px)',
                border: '1px solid var(--border-2)',
                background: active ? 'var(--primary-deep)' : 'var(--surface-2)',
                color: active ? 'var(--surface)' : 'var(--ink)',
                fontSize: '0.82rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              {reg.label} ({count})
            </button>
          );
        })}
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(330px, 1fr))',
          gap: '1rem',
        }}
      >
        {visibleTopics.map((topic) => {
          const matchedNews = matchRelatedStories(topic, newsItems);
          const picked = selectedOptions[topic.id];
          const feedback = voteFeedback[topic.id];
          const leadSourceImg = matchedNews.find((n) => n.thumbnailUrl)?.thumbnailUrl ?? null;
          const recreatedThumb = buildRecreatedThumbnailUrl({
            title: topic.title,
            regionLabel: topic.regionLabel,
            category: topic.category,
            rawMediaUrl: leadSourceImg,
          });

          return (
            <article
              key={topic.id}
              style={{
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: '0.75rem',
                padding: '1.1rem',
                background: 'var(--surface-2)',
                border: '1px solid var(--border)',
                borderRadius: 'var(--r-md, 13px)',
              }}
            >
              <div>
                <Link
                  href={`/issue/${topic.id}`}
                  style={{
                    display: 'block',
                    marginBottom: '0.7rem',
                    borderRadius: 'var(--r-sm, 9px)',
                    overflow: 'hidden',
                    border: '1px solid var(--border-2)',
                    aspectRatio: '16 / 9',
                    background: 'var(--ink)',
                  }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={recreatedThumb}
                    alt={`${topic.regionLabel} priority topic thumbnail`}
                    loading="lazy"
                    style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                  />
                </Link>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '0.5rem',
                    marginBottom: '0.45rem',
                    fontSize: '0.75rem',
                  }}
                >
                  <span
                    style={{
                      padding: '0.16rem 0.55rem',
                      borderRadius: 'var(--r-pill, 999px)',
                      background: 'var(--primary-soft)',
                      color: 'var(--primary-deep)',
                      fontWeight: 700,
                    }}
                  >
                    {topic.regionLabel} · {topic.category}
                  </span>
                  <span style={{ color: 'var(--muted)', fontWeight: 600 }}>Off-chain sentiment</span>
                </div>

                <h3 style={{ fontSize: '0.98rem', fontWeight: 700, color: 'var(--ink)', lineHeight: 1.35, margin: '0 0 0.4rem' }}>
                  <Link href={`/issue/${topic.id}`} style={{ color: 'var(--ink)', textDecoration: 'none' }}>
                    {topic.title}
                  </Link>
                </h3>

                <p style={{ fontSize: '0.83rem', color: 'var(--ink-soft)', lineHeight: 1.5, margin: '0 0 0.55rem' }}>
                  {topic.description}
                </p>

                <div style={{ fontSize: '0.76rem', color: 'var(--muted)', marginBottom: '0.65rem' }}>
                  <strong>Primary records:</strong> {topic.primaryReferences.join(' · ')}
                </div>

                <div style={{ display: 'grid', gap: '0.4rem' }}>
                  {topic.options.map((opt) => {
                    const isPicked = picked === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={isPicked}
                        onClick={() => castRegionalVote(topic.id, opt.id)}
                        style={{
                          textAlign: 'left',
                          padding: '0.5rem 0.65rem',
                          borderRadius: 'var(--r-sm, 9px)',
                          border: isPicked ? '1px solid var(--for)' : '1px solid var(--border-2)',
                          background: isPicked ? 'var(--for-soft)' : 'var(--surface)',
                          color: 'var(--ink)',
                          fontSize: '0.8rem',
                          lineHeight: 1.4,
                          cursor: 'pointer',
                        }}
                      >
                        {opt.optionText}
                      </button>
                    );
                  })}
                </div>

                {feedback && (
                  <p style={{ fontSize: '0.77rem', color: 'var(--primary-deep)', margin: '0.45rem 0 0', fontWeight: 600 }}>
                    {feedback}
                  </p>
                )}
              </div>

              <div style={{ paddingTop: '0.55rem', borderTop: '1px solid var(--border)', fontSize: '0.78rem' }}>
                <div style={{ color: 'var(--muted)', marginBottom: '0.35rem' }}>
                  <strong>Independent desks:</strong>{' '}
                  {topic.regionalSourceIds
                    .map((sid) => sourceMap.get(sid)?.name ?? sid)
                    .join(' · ')}
                </div>

                {matchedNews.length > 0 && (
                  <ul style={{ margin: '0.3rem 0 0.45rem', paddingLeft: '1rem', lineHeight: 1.45 }}>
                    {matchedNews.map((n) => (
                      <li key={n.id}>
                        <a
                          href={n.link}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{ color: 'var(--primary-deep)', fontWeight: 600 }}
                        >
                          {n.sourceName}: {n.title.slice(0, 72)}… ↗
                        </a>
                      </li>
                    ))}
                  </ul>
                )}

                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <Link href={`/issue/${topic.id}`} style={{ color: 'var(--primary-deep)', fontWeight: 700 }}>
                    Open Ballot &amp; Cohorts →
                  </Link>
                  <Link
                    href={`/propose?title=${encodeURIComponent(topic.title)}`}
                    style={{ color: 'var(--ink-soft)', fontWeight: 600 }}
                  >
                    Propose Amendment →
                  </Link>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {compact && region === 'all' && topics.length > visibleTopics.length && (
        <div style={{ marginTop: '1rem', textAlign: 'right' }}>
          <Link href="/topics" style={{ color: 'var(--primary-deep)', fontWeight: 700, fontSize: '0.88rem' }}>
            Explore all {topics.length} regional priority topics across 8 countries →
          </Link>
        </div>
      )}
    </section>
  );
}
