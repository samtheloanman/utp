'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import type { NewsItem } from '@/lib/news/rss';
import type { NewsTier } from '@/lib/news/sources';
import styles from './news.module.css';

const TIER_LABELS: Record<'all' | NewsTier, string> = {
  all: 'All Sources',
  nonprofit_investigative: 'Nonprofit & Investigative',
  global: 'Global',
  independent: 'Independent',
};

interface NewsFeedClientProps {
  items: NewsItem[];
  activeSourceCount: number;
  failedSourceCount: number;
}

export function NewsFeedClient({
  items,
  activeSourceCount,
  failedSourceCount,
}: NewsFeedClientProps) {
  const [tier, setTier] = useState<'all' | NewsTier>('all');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (tier !== 'all' && item.tier !== tier) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.sourceName.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q)
      );
    });
  }, [items, tier, query]);

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.title}>Independent &amp; Global News</h1>
        <p className={styles.subtitle}>
          Direct RSS headlines from nonprofit investigative newsrooms, international
          outlets, and independent publications — zero algorithmic ranking.
        </p>
        <p className={styles.meta}>
          Showing {filtered.length} of {items.length} stories from {activeSourceCount} live
          feeds{failedSourceCount > 0 ? ` (${failedSourceCount} unavailable)` : ''}.
        </p>
      </header>

      <div className={styles.controls}>
        <div className={styles.tabs} role="tablist" aria-label="Source tier filter">
          {(Object.keys(TIER_LABELS) as Array<'all' | NewsTier>).map((key) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tier === key}
              className={`${styles.tab} ${tier === key ? styles.tabActive : ''}`}
              onClick={() => setTier(key)}
            >
              {TIER_LABELS[key]}
            </button>
          ))}
        </div>
        <input
          type="search"
          aria-label="Search headlines"
          placeholder="Filter headlines or outlets..."
          className={styles.search}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      {filtered.length === 0 ? (
        <div className={styles.empty}>
          No stories match your current filter or feeds are temporarily unreachable.
        </div>
      ) : (
        <div className={styles.grid}>
          {filtered.map((item) => {
            const dateLabel = new Date(item.publishedAt).toLocaleDateString('en-US', {
              month: 'short',
              day: 'numeric',
              timeZone: 'UTC',
            });
            const proposeHref = `/propose?title=${encodeURIComponent(item.title)}&sourceUrl=${encodeURIComponent(item.link)}`;
            return (
              <article key={item.id} className={styles.card}>
                <div>
                  <div className={styles.cardTop}>
                    <span>
                      <strong>{item.sourceName}</strong> · {item.region}
                    </span>
                    <span className={styles.badge}>{TIER_LABELS[item.tier]}</span>
                  </div>
                  <h2 className={styles.headline} style={{ marginTop: '0.5rem' }}>
                    <a href={item.link} target="_blank" rel="noopener noreferrer">
                      {item.title}
                    </a>
                  </h2>
                  {item.summary && (
                    <p className={styles.summary} style={{ marginTop: '0.45rem' }}>
                      {item.summary}
                    </p>
                  )}
                </div>
                <div className={styles.cardFooter}>
                  <span>{dateLabel}</span>
                  <div style={{ display: 'flex', gap: '0.85rem', alignItems: 'center' }}>
                    <a
                      href={item.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={styles.proposeLink}
                    >
                      Read source ↗
                    </a>
                    <Link href={proposeHref} className={styles.proposeLink}>
                      Propose Ballot →
                    </Link>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}
