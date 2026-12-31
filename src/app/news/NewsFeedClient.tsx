'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import type { StoredBill } from '@/lib/civic/storedBills';
import type { NewsItem } from '@/lib/news/rss';
import {
  EDITORIAL_LENS_LABELS,
  NEWS_SOURCES,
  type EditorialLens,
  type NewsTier,
} from '@/lib/news/sources';
import { buildStoryClustersAndPatterns, type StoryCluster } from '@/lib/news/patterns';
import { generateVerboseClusterDossier } from '@/lib/news/analysis';
import { correlateOppositeViews } from '@/lib/news/solutions';
import type { PublishedEditorialArticle } from '@/lib/news/syndication';
import { buildRecreatedThumbnailUrl } from '@/lib/news/thumbnails';
import { RegionalTopicsExplorer } from '@/components/news/RegionalTopicsExplorer';
import styles from './news.module.css';

const STORIES_PER_PAGE = 20;
const AUTO_THUMBNAIL_LIMIT = 6;

const TIER_LABELS: Record<'all' | NewsTier, string> = {
  all: 'All Independent',
  video_journalism: 'Video Journalism',
  nonprofit_investigative: 'Primary-Doc Investigative',
  independent: 'Independent Print',
  global: 'Global & Multipolar',
};

interface NewsFeedClientProps {
  items: NewsItem[];
  activeSourceCount: number;
  failedSourceCount: number;
  storedBills?: StoredBill[];
  publishedArticles?: PublishedEditorialArticle[];
}

function ClusterDossierDrawer({ cluster }: { cluster: StoryCluster }) {
  const dossier = useMemo(() => generateVerboseClusterDossier(cluster), [cluster]);
  const opposite = useMemo(() => correlateOppositeViews(cluster), [cluster]);

  return (
    <div className={styles.dossierPanel}>
      <div>
        <strong style={{ color: 'var(--ink)', fontSize: '0.9rem' }}>
          Executive Summary (Loaded Terms Detected: {dossier.neutralityAudit.loadedTermCount})
        </strong>
        <p className={styles.summary} style={{ marginTop: '0.35rem' }}>
          {dossier.executiveSummary}
        </p>
      </div>

      <div>
        <strong style={{ color: 'var(--ink)', fontSize: '0.88rem' }}>Verifiable Key Points &amp; Source Ledger</strong>
        <ul style={{ margin: '0.4rem 0 0', paddingLeft: '1.15rem', color: 'var(--ink-soft)', fontSize: '0.85rem', lineHeight: 1.55 }}>
          {dossier.keyPoints.map((kp) => (
            <li key={`${kp.sourceId}:${kp.sourceUrl}`}>
              {kp.statement}{' '}
              <a href={kp.sourceUrl} target="_blank" rel="noopener noreferrer" className={styles.proposeLink}>
                ({kp.editorialLensLabel} ↗)
              </a>
            </li>
          ))}
        </ul>
      </div>

      <div>
        <strong style={{ color: 'var(--ink)', fontSize: '0.88rem' }}>Opposite-View Fact Correlation</strong>
        <p style={{ margin: '0.2rem 0 0.55rem', fontSize: '0.8rem', color: 'var(--muted)' }}>
          {opposite.statusNote}
        </p>
        <div className={styles.oppositeGrid}>
          <div className={styles.lensBox}>
            <div style={{ fontWeight: 700, fontSize: '0.82rem', color: 'var(--primary-deep)', marginBottom: '0.35rem' }}>
              Perspective A: {opposite.sideA.lensLabel}
            </div>
            {opposite.sideA.facts.map((f) => (
              <p key={f.sourceUrl} style={{ margin: '0 0 0.35rem', fontSize: '0.83rem', color: 'var(--ink-soft)' }}>
                {f.claim} —{' '}
                <a href={f.sourceUrl} target="_blank" rel="noopener noreferrer" className={styles.proposeLink}>
                  {f.sourceName} ↗
                </a>
              </p>
            ))}
          </div>
          {opposite.hasMultiLensComparison && (
            <div className={styles.lensBox}>
              <div style={{ fontWeight: 700, fontSize: '0.82rem', color: 'var(--primary-deep)', marginBottom: '0.35rem' }}>
                Perspective B: {opposite.sideB.lensLabel}
              </div>
              {opposite.sideB.facts.map((f) => (
                <p key={f.sourceUrl} style={{ margin: '0 0 0.35rem', fontSize: '0.83rem', color: 'var(--ink-soft)' }}>
                  {f.claim} —{' '}
                  <a href={f.sourceUrl} target="_blank" rel="noopener noreferrer" className={styles.proposeLink}>
                    {f.sourceName} ↗
                  </a>
                </p>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className={styles.solutionBox}>
        <strong style={{ color: 'var(--ink)', fontSize: '0.88rem' }}>
          Candidate Civic Solutions (Correlated From Shared Facts)
        </strong>
        {opposite.correlatedSharedFacts.length > 0 && (
          <ul style={{ margin: '0.35rem 0 0.6rem', paddingLeft: '1.1rem', fontSize: '0.82rem', color: 'var(--ink-soft)' }}>
            {opposite.correlatedSharedFacts.map((fact) => (
              <li key={fact}>{fact}</li>
            ))}
          </ul>
        )}
        {opposite.candidateSolutions.map((sol) => (
          <div key={sol.title} style={{ marginTop: '0.45rem', fontSize: '0.84rem', color: 'var(--ink)' }}>
            <strong>{sol.title}:</strong> {sol.mechanism}{' '}
            <Link href={sol.proposeHref} className={styles.proposeLink}>
              Propose Solution Ballot →
            </Link>
          </div>
        ))}
      </div>
    </div>
  );
}

export function NewsFeedClient({
  items,
  activeSourceCount,
  failedSourceCount,
  storedBills = [],
  publishedArticles = [],
}: NewsFeedClientProps) {
  const [tier, setTier] = useState<'all' | NewsTier>('all');
  const [selectedLens, setSelectedLens] = useState<'all' | EditorialLens>('all');
  const [includePublicBroadcasters, setIncludePublicBroadcasters] = useState(false);
  const [query, setQuery] = useState('');
  const [expandedClusters, setExpandedClusters] = useState<Record<string, boolean>>({});
  const [visibleCount, setVisibleCount] = useState(STORIES_PER_PAGE);

  const resetPagination = () => setVisibleCount(STORIES_PER_PAGE);

  const sourceMap = useMemo(() => new Map(NEWS_SOURCES.map((s) => [s.id, s])), []);

  const scopedItems = useMemo(() => {
    return items.filter((item) => {
      const src = sourceMap.get(item.sourceId);
      const funding = item.fundingModel ?? src?.fundingModel ?? 'independent_media';
      if (!includePublicBroadcasters && funding === 'public_state_funded') return false;
      return true;
    });
  }, [items, includePublicBroadcasters, sourceMap]);

  const patternGraph = useMemo(
    () => buildStoryClustersAndPatterns(scopedItems, storedBills),
    [scopedItems, storedBills],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return scopedItems.filter((item) => {
      const lens = item.editorialLens ?? sourceMap.get(item.sourceId)?.editorialLens;
      if (tier !== 'all' && item.tier !== tier) return false;
      if (selectedLens !== 'all' && lens !== selectedLens) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.sourceName.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q)
      );
    });
  }, [scopedItems, tier, selectedLens, query, sourceMap]);

  const visibleStories = useMemo(() => filtered.slice(0, visibleCount), [filtered, visibleCount]);
  const topClusters = useMemo(() => patternGraph.clusters.slice(0, 4), [patternGraph]);

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <div>
          <h1 className={styles.title}>Multipolar Wire &amp; Independent Evidence Desk</h1>
          <p className={styles.subtitle}>
            Consolidated non-mainstream investigative newsrooms, independent print desks, and YouTube video journalism
            across editorial lenses — linking directly to cited primary reports and outlet disclosures.
          </p>
          <p className={styles.meta}>
            Showing {visibleStories.length} of {filtered.length} matching stories ({scopedItems.length} total across {activeSourceCount} live feeds
            {failedSourceCount > 0 ? ` · ${failedSourceCount} unreachable` : ''}). All synthesis logs through the Human
            Editorial Gate before publication.
          </p>
        </div>
        <div className={styles.headerActions}>
          <Link href="/topics" className={styles.actionPill}>
            8-Country Topics (24) →
          </Link>
          <Link href="/news/desk" className={`${styles.actionPill} ${styles.actionPillPrimary}`}>
            Human Editorial Gate →
          </Link>
          <a href="/news/feed.xml" className={styles.actionPill}>
            CC-BY RSS Feed
          </a>
          <a href="/news/feed.json" className={styles.actionPill}>
            JSON Feed
          </a>
        </div>
      </header>

      <RegionalTopicsExplorer newsItems={scopedItems} compact={true} />

      <section className={styles.spectrumBar} aria-label="Decision-model editorial spectrum and funding gate">
        <div className={styles.spectrumHeader}>
          <h2 className={styles.spectrumTitle}>
            Fact-First Spectrum Disclosure (Jev / Kev / MCDA Charter Audit)
          </h2>
          <label className={styles.toggleLabel}>
            <input
              type="checkbox"
              checked={includePublicBroadcasters}
              onChange={(e) => setIncludePublicBroadcasters(e.target.checked)}
            />
            Include public / state-funded broadcasters (NPR, Al Jazeera, DW, France 24)
          </label>
        </div>
        <div className={styles.lensChips}>
          <button
            type="button"
            className={`${styles.lensChip} ${selectedLens === 'all' ? styles.lensChipActive : ''}`}
            onClick={() => {
              setSelectedLens('all');
              resetPagination();
            }}
          >
            All Perspectives ({scopedItems.length})
          </button>
          {(Object.keys(EDITORIAL_LENS_LABELS) as EditorialLens[]).map((lens) => (
            <button
              key={lens}
              type="button"
              className={`${styles.lensChip} ${selectedLens === lens ? styles.lensChipActive : ''}`}
              onClick={() => {
                setSelectedLens(lens);
                resetPagination();
              }}
            >
              {EDITORIAL_LENS_LABELS[lens]} ({patternGraph.lensDistribution[lens] ?? 0})
            </button>
          ))}
        </div>
      </section>

      {publishedArticles.length > 0 && (
        <section className={styles.publishedStrip} aria-label="Human-finalized editorial articles">
          <h2 className={styles.sectionHeading}>Human-Finalized Civic Syntheses (CC-BY-4.0 Syndicated)</h2>
          <p className={styles.sectionLead}>
            Written and verified by human editors from logged multi-perspective dossiers; open for external newsroom republication.
          </p>
          <div style={{ display: 'grid', gap: '0.65rem' }}>
            {publishedArticles.map((art) => (
              <div key={art.id} style={{ display: 'flex', justifyContent: 'space-between', gap: '0.75rem', flexWrap: 'wrap' }}>
                <Link href={`/news/articles/${art.slug}`} style={{ fontWeight: 700, color: 'var(--ink)' }}>
                  {art.title}
                </Link>
                <span style={{ fontSize: '0.8rem', color: 'var(--primary-deep)', fontWeight: 600 }}>
                  {art.citedSources.length} verified sources · {art.license} →
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {topClusters.length > 0 && (
        <section className={styles.clusterSection} aria-label="Cross-story patterns and multi-perspective synthesis">
          <h2 className={styles.sectionHeading}>Cross-Story Patterns &amp; Multi-Perspective Fact Correlation</h2>
          <p className={styles.sectionLead}>
            Non-obvious structural links across outlets, regions, and active legislation — pairing opposing viewpoints to compare cited claims and actionable solutions.
          </p>
          <div className={styles.clusterList}>
            {topClusters.map((cluster) => {
              const isOpen = Boolean(expandedClusters[cluster.clusterKey]);
              return (
                <article key={cluster.clusterKey} className={styles.clusterCard}>
                  <div className={styles.clusterTop}>
                    {cluster.isCrossSpectrumConvergence && (
                      <span className={styles.convergenceBadge}>
                        Cross-Spectrum Convergence ({cluster.distinctLenses.length} lenses)
                      </span>
                    )}
                    <span className={styles.mechBadge}>{cluster.items.length} cited reports</span>
                    {cluster.mechanisms.map((m) => (
                      <span key={m} className={styles.mechBadge}>
                        {m}
                      </span>
                    ))}
                  </div>
                  <h3 className={styles.headline}>{cluster.headline}</h3>
                  <p style={{ margin: '0.35rem 0 0.55rem', fontSize: '0.83rem', color: 'var(--muted)' }}>
                    Outlets: {cluster.items.map((i) => i.sourceName).join(' · ')}
                    {cluster.relatedBills.length > 0
                      ? ` · Linked Legislation: ${cluster.relatedBills.map((b) => b.number).join(', ')}`
                      : ''}
                  </p>
                  {cluster.patternBridges.length > 0 && (
                    <p style={{ margin: '0 0 0.55rem', fontSize: '0.81rem', color: 'var(--primary-deep)' }}>
                      Related Pattern Bridge: {cluster.patternBridges[0].rationale} → &ldquo;
                      {cluster.patternBridges[0].targetHeadline}&rdquo;
                    </p>
                  )}
                  <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center' }}>
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() =>
                        setExpandedClusters((prev) => ({
                          ...prev,
                          [cluster.clusterKey]: !prev[cluster.clusterKey],
                        }))
                      }
                    >
                      {isOpen ? 'Hide Dossier & Solutions' : 'Inspect Full Dossier & Solutions'}
                    </button>
                    <Link href="/news/desk" className={styles.proposeLink} style={{ fontSize: '0.82rem' }}>
                      Review in Human Editorial Desk →
                    </Link>
                  </div>
                  {isOpen && <ClusterDossierDrawer cluster={cluster} />}
                </article>
              );
            })}
          </div>
        </section>
      )}

      <div className={styles.controls}>
        <div className={styles.tabs} role="tablist" aria-label="Source tier filter">
          {(Object.keys(TIER_LABELS) as Array<'all' | NewsTier>).map((key) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tier === key}
              className={`${styles.tab} ${tier === key ? styles.tabActive : ''}`}
              onClick={() => {
                setTier(key);
                resetPagination();
              }}
            >
              {TIER_LABELS[key]}
            </button>
          ))}
        </div>
        <input
          type="search"
          aria-label="Search headlines"
          placeholder="Search outlets, video channels, bills, or topics..."
          className={styles.search}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            resetPagination();
          }}
        />
      </div>

      {filtered.length === 0 ? (
        <div className={styles.empty}>No stories match your current perspective or keyword filter.</div>
      ) : (
        <>
          <div className={styles.grid}>
            {visibleStories.map((item, idx) => {
              const src = sourceMap.get(item.sourceId);
              const lens = item.editorialLens ?? src?.editorialLens;
              const isVideo = (item.format ?? src?.format) === 'youtube';
              const dateLabel = new Date(item.publishedAt).toLocaleDateString('en-US', {
                month: 'short',
                day: 'numeric',
                timeZone: 'UTC',
              });
              const proposeHref = `/propose?title=${encodeURIComponent(item.title)}&sourceUrl=${encodeURIComponent(item.link)}`;
              const showThumb = Boolean(item.thumbnailUrl) || idx < AUTO_THUMBNAIL_LIMIT;
              const recreatedThumb = showThumb
                ? buildRecreatedThumbnailUrl({
                    title: item.title,
                    regionLabel: item.region,
                    category: isVideo ? 'VIDEO' : 'WIRE',
                    sourceName: item.sourceName,
                    rawMediaUrl: item.thumbnailUrl ?? null,
                  })
                : null;
              return (
                <article key={item.id} className={styles.card}>
                  <div>
                    {recreatedThumb && (
                      <a
                        href={item.link}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                          display: 'block',
                          marginBottom: '0.7rem',
                          borderRadius: 'var(--r-sm, 9px)',
                          overflow: 'hidden',
                          border: '1px solid var(--border)',
                          aspectRatio: '16 / 9',
                          background: 'var(--ink)',
                        }}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={recreatedThumb}
                          alt={`${item.sourceName} story thumbnail`}
                          loading="lazy"
                          decoding="async"
                          style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                        />
                      </a>
                    )}
                    <div className={styles.cardTop}>
                      <span>
                        <strong>{item.sourceName}</strong> · {item.region}
                      </span>
                      <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                        {isVideo && <span className={styles.videoBadge}>YouTube Video</span>}
                        <span className={styles.badge}>
                          {lens ? EDITORIAL_LENS_LABELS[lens] : TIER_LABELS[item.tier]}
                        </span>
                      </div>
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
                      <a href={item.link} target="_blank" rel="noopener noreferrer" className={styles.proposeLink}>
                        {isVideo ? 'Watch source ↗' : 'Read source ↗'}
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
          {visibleCount < filtered.length && (
            <div style={{ display: 'flex', justifyContent: 'center', marginTop: '1.5rem' }}>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setVisibleCount((c) => c + STORIES_PER_PAGE)}
              >
                Show more stories ({filtered.length - visibleCount} remaining)
              </button>
            </div>
          )}
        </>
      )}
    </main>
  );
}
