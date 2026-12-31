import React from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import { REGIONAL_PRIORITY_TOPICS } from '@/data/regionalPriorityTopics';
import { fetchIndependentNews } from '@/lib/news/rss';
import { getIndependentSources } from '@/lib/news/sources';
import { RegionalTopicsExplorer } from '@/components/news/RegionalTopicsExplorer';

export const revalidate = 600;

export const metadata: Metadata = {
  title: '24 Global Regional Priority Topics (8 Countries) | Uniting the People',
  description:
    'Balanced, primary-record-grounded civic and geopolitical priority ballots across USA, China, Ukraine, Russia, India, Iran, Palestine, and Israel.',
};

export default async function RegionalTopicsPage() {
  const { items } = await fetchIndependentNews(getIndependentSources({ includePublicBroadcasters: false }), 4);

  return (
    <main style={{ maxWidth: 1180, margin: '0 auto', padding: '2rem 1.25rem 4rem' }}>
      <header style={{ marginBottom: '1.35rem', display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ fontSize: 'clamp(1.8rem, 3vw, 2.35rem)', fontWeight: 800, color: 'var(--ink)', margin: '0 0 0.4rem' }}>
            8-Country Civic &amp; Geopolitical Topic Atlas
          </h1>
          <p style={{ color: 'var(--ink-soft)', maxWidth: '72ch', margin: 0, lineHeight: 1.55 }}>
            24 non-partisan, multi-option solution ballots across USA, China, Ukraine, Russia, India, Iran, Palestine,
            and Israel — comparing In-Country, Displaced/Diaspora, and Global voter cohorts alongside verified
            independent reporting.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
          <Link href="/news" className="btn btn-ghost btn-sm">
            ← Multipolar News Wire
          </Link>
          <Link href="/news/desk" className="btn btn-primary btn-sm">
            Human Editorial Gate →
          </Link>
        </div>
      </header>

      <RegionalTopicsExplorer topics={REGIONAL_PRIORITY_TOPICS} newsItems={items} compact={false} />
    </main>
  );
}
