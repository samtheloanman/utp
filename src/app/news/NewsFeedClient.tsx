'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { StoredBill } from '@/lib/civic/storedBills';
import type { NewsItem } from '@/lib/news/rss';
import {
  EDITORIAL_LENS_LABELS,
  NEWS_SOURCES,
  type EditorialLens,
  type FundingModel,
  type NewsTier,
} from '@/lib/news/sources';
import { safeHref, type PublishedEditorialArticle } from '@/lib/news/syndication';
import type { StoryDto, StoryPage } from '@/lib/stories/types';
import { EIGHT_TARGET_REGIONS, REGIONAL_PRIORITY_TOPICS } from '@/data/regionalPriorityTopics';
import { resolveTopicImage } from '@/lib/topicMedia';
import { TopBar } from '@/components/ui/Shared';
import { Icon } from '@/components/ui/icons';

const STORIES_PER_PAGE = 20;
const SAVED_STORIES_KEY = 'utp:savedStories';

const TIER_LABELS: Record<'all' | NewsTier, string> = {
  all: 'All Independent',
  video_journalism: 'Video Journalism',
  nonprofit_investigative: 'Primary-Doc Investigative',
  independent: 'Independent Print',
  global: 'Global & Multipolar',
};

type SidebarView = 'today' | 'blindspot' | 'saved';

interface MagazineCardItem {
  id: string;
  storyUuid: string | null;
  eventId: string | null;
  title: string;
  url: string;
  sourceId: string;
  sourceName: string;
  region: string;
  lens: EditorialLens | undefined;
  tier: NewsTier;
  isVideo: boolean;
  fundingModel: FundingModel;
  excerpt: string;
  imageUrl: string;
  topicSlug: string | null;
  totalSources: number;
  isBlindspot: boolean;
  commentCount: number;
  publishedAt: string;
}

export interface NewsFeedClientProps {
  items: NewsItem[];
  activeSourceCount: number;
  failedSourceCount: number;
  storedBills?: StoredBill[];
  publishedArticles?: PublishedEditorialArticle[];
  initialStories?: StoryDto[];
  initialNextCursor?: string | null;
  initialView?: SidebarView;
  initialTopic?: string | null;
  initialQuery?: string;
}

function formatRelativeOrDate(iso: string): string {
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return '';
  const diffMin = Math.max(1, Math.round((Date.now() - ts) / 60_000));
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

function formatMastheadDate(iso?: string): string {
  const base = iso && !Number.isNaN(Date.parse(iso)) ? new Date(iso) : new Date();
  return base.toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' });
}

export function NewsFeedClient({
  items,
  activeSourceCount,
  failedSourceCount,
  publishedArticles = [],
  initialStories = [],
  initialNextCursor = null,
  initialView = 'today',
  initialTopic = null,
  initialQuery = '',
}: NewsFeedClientProps) {
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [view, setView] = useState<SidebarView>(initialView);
  const [tier, setTier] = useState<'all' | NewsTier>('all');
  const [selectedLens, setSelectedLens] = useState<'all' | EditorialLens>('all');
  const [selectedRegion, setSelectedRegion] = useState<string>('all');
  const [selectedTopicSlug, setSelectedTopicSlug] = useState<string | null>(initialTopic);
  const [includePublicBroadcasters, setIncludePublicBroadcasters] = useState(false);
  const [query, setQuery] = useState(initialQuery);
  const [visibleCount, setVisibleCount] = useState(STORIES_PER_PAGE);
  const [savedIds, setSavedIds] = useState<string[]>([]);

  const [stories, setStories] = useState<StoryDto[]>(initialStories);
  const [nextCursor, setNextCursor] = useState<string | null>(initialNextCursor);
  const [loadingMore, setLoadingMore] = useState(false);

  const sourceMap = useMemo(() => new Map(NEWS_SOURCES.map((s) => [s.id, s])), []);
  const usingStoredStories = stories.length > 0;

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(SAVED_STORIES_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setSavedIds(parsed.filter((x): x is string => typeof x === 'string'));
      }
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const toggleSave = useCallback((cardId: string) => {
    setSavedIds((prev) => {
      const next = prev.includes(cardId) ? prev.filter((id) => id !== cardId) : [...prev, cardId];
      try {
        window.localStorage.setItem(SAVED_STORIES_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage write errors
      }
      return next;
    });
  }, []);

  const loadMoreStoredStories = async () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const sp = new URLSearchParams({ cursor: nextCursor, limit: String(STORIES_PER_PAGE) });
      if (selectedTopicSlug) sp.set('topic', selectedTopicSlug);
      const res = await fetch(`/api/stories?${sp.toString()}`);
      if (res.ok) {
        const page = (await res.json()) as StoryPage;
        setStories((prev) => {
          const existing = new Set(prev.map((s) => s.id));
          return [...prev, ...(page.stories ?? []).filter((s) => !existing.has(s.id))];
        });
        setNextCursor(page.nextCursor ?? null);
        setVisibleCount((c) => c + STORIES_PER_PAGE);
      }
    } catch {
      // Keep current stories rendered if network fails
    } finally {
      setLoadingMore(false);
    }
  };

  const handleTopicFilter = async (topicSlug: string | null) => {
    setSelectedTopicSlug(topicSlug);
    setVisibleCount(STORIES_PER_PAGE);
    if (!usingStoredStories && initialStories.length === 0) return;
    try {
      const sp = new URLSearchParams({ limit: String(STORIES_PER_PAGE) });
      if (topicSlug) sp.set('topic', topicSlug);
      const res = await fetch(`/api/stories?${sp.toString()}`);
      if (res.ok) {
        const page = (await res.json()) as StoryPage;
        setStories(page.stories ?? []);
        setNextCursor(page.nextCursor ?? null);
      }
    } catch {
      // Retain existing client filter state on fetch failure
    }
  };

  const normalizedCards = useMemo<MagazineCardItem[]>(() => {
    if (usingStoredStories) {
      return stories.map((st) => {
        const src = sourceMap.get(st.sourceId);
        const safeImg = st.thumbnailUrl ? safeHref(st.thumbnailUrl) : null;
        return {
          id: st.id,
          storyUuid: st.id,
          eventId: st.eventId,
          title: st.title,
          url: safeHref(st.url) ?? '/news',
          sourceId: st.sourceId,
          sourceName: st.sourceName,
          region: src?.region ?? 'Global',
          lens: st.lens,
          tier: src?.tier ?? 'independent',
          isVideo: src?.format === 'youtube',
          fundingModel: src?.fundingModel ?? 'independent_media',
          excerpt: st.rawExcerpt,
          imageUrl: safeImg ?? resolveTopicImage({ id: st.topicSlug ?? st.id, title: st.title }),
          topicSlug: st.topicSlug,
          totalSources: st.totalSources,
          isBlindspot: st.isBlindspot,
          commentCount: st.commentCount,
          publishedAt: st.publishedAt,
        };
      });
    }

    return items.map((item) => {
      const src = sourceMap.get(item.sourceId);
      const safeImg = item.thumbnailUrl ? safeHref(item.thumbnailUrl) : null;
      return {
        id: item.id,
        storyUuid: null,
        eventId: null,
        title: item.title,
        url: safeHref(item.link) ?? '/news',
        sourceId: item.sourceId,
        sourceName: item.sourceName,
        region: item.region,
        lens: item.editorialLens ?? src?.editorialLens,
        tier: item.tier,
        isVideo: (item.format ?? src?.format) === 'youtube',
        fundingModel: item.fundingModel ?? src?.fundingModel ?? 'independent_media',
        excerpt: item.summary,
        imageUrl: safeImg ?? resolveTopicImage({ id: item.id, title: item.title }),
        topicSlug: null,
        totalSources: 1,
        isBlindspot: false,
        commentCount: 0,
        publishedAt: item.publishedAt,
      };
    });
  }, [usingStoredStories, stories, items, sourceMap]);

  const scopedCards = useMemo(() => {
    return normalizedCards.filter((c) => {
      if (!includePublicBroadcasters && c.fundingModel === 'public_state_funded') return false;
      return true;
    });
  }, [normalizedCards, includePublicBroadcasters]);

  const allPerspectivesCount = useMemo(() => {
    const seenEvents = new Set<string>();
    let count = 0;
    for (const c of scopedCards) {
      if (c.eventId) {
        if (seenEvents.has(c.eventId)) continue;
        seenEvents.add(c.eventId);
      }
      count += 1;
    }
    return count;
  }, [scopedCards]);

  const lensCounts = useMemo(() => {
    const counts: Partial<Record<EditorialLens, number>> = {};
    const seenPerLens = new Map<EditorialLens, Set<string>>();
    for (const c of scopedCards) {
      if (!c.lens) continue;
      if (c.eventId) {
        let seen = seenPerLens.get(c.lens);
        if (!seen) {
          seen = new Set<string>();
          seenPerLens.set(c.lens, seen);
        }
        if (seen.has(c.eventId)) continue;
        seen.add(c.eventId);
      }
      counts[c.lens] = (counts[c.lens] ?? 0) + 1;
    }
    return counts;
  }, [scopedCards]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matching = scopedCards.filter((c) => {
      if (view === 'blindspot' && !c.isBlindspot) return false;
      if (view === 'saved' && !savedIds.includes(c.id)) return false;
      if (tier !== 'all' && c.tier !== tier) return false;
      if (selectedLens !== 'all' && c.lens !== selectedLens) return false;
      if (selectedTopicSlug && c.topicSlug !== selectedTopicSlug) {
        const topicMeta = REGIONAL_PRIORITY_TOPICS.find((t) => t.slug === selectedTopicSlug);
        if (!topicMeta || !topicMeta.keywords.some((kw) => (c.title + ' ' + c.excerpt).toLowerCase().includes(kw))) {
          return false;
        }
      }
      if (selectedRegion !== 'all') {
        const hay = `${c.region} ${c.title} ${c.topicSlug ?? ''}`.toLowerCase();
        if (!hay.includes(selectedRegion.toLowerCase())) return false;
      }
      if (!q) return true;
      return (
        c.title.toLowerCase().includes(q) ||
        c.sourceName.toLowerCase().includes(q) ||
        c.excerpt.toLowerCase().includes(q)
      );
    });

    const seenEvents = new Set<string>();
    const deduped: MagazineCardItem[] = [];
    for (const c of matching) {
      if (c.eventId) {
        if (seenEvents.has(c.eventId)) continue;
        seenEvents.add(c.eventId);
      }
      deduped.push(c);
    }
    return deduped;
  }, [scopedCards, view, savedIds, tier, selectedLens, selectedTopicSlug, selectedRegion, query]);

  const visibleCards = useMemo(() => filtered.slice(0, visibleCount), [filtered, visibleCount]);
  const topRowCards = visibleCards.slice(0, 3);
  const splitRowCards = visibleCards.slice(3, 5);
  const streamCards = visibleCards.slice(5);

  const resetPaging = () => setVisibleCount(STORIES_PER_PAGE);

  const renderCardDestination = (card: MagazineCardItem, children: React.ReactNode, className?: string) => {
    if (card.storyUuid) {
      return (
        <Link href={`/news/stories/${card.storyUuid}`} className={className}>
          {children}
        </Link>
      );
    }
    return (
      <a href={card.url} target="_blank" rel="noopener noreferrer" className={className}>
        {children}
      </a>
    );
  };

  return (
    <div className="app">
      <TopBar
        query={query}
        onQuery={(v) => {
          setQuery(v);
          resetPaging();
        }}
      />

      <div className={`an-shell${sidebarOpen ? '' : ' sidebar-collapsed'}`}>
        <aside className="an-sidebar" aria-label="News navigation sidebar">
          <div className="an-side-search">
            <Icon name="search" size={14} stroke={2} />
            <input
              type="search"
              aria-label="Search headlines"
              placeholder="Search outlets, regions, topics…"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                resetPaging();
              }}
            />
          </div>

          <div className="an-side-group">
            <button
              type="button"
              className={`an-side-item${view === 'today' && selectedRegion === 'all' && !selectedTopicSlug ? ' active' : ''}`}
              onClick={() => {
                setView('today');
                setSelectedRegion('all');
                setSelectedLens('all');
                setTier('all');
                void handleTopicFilter(null);
              }}
            >
              <Icon name="news" size={15} stroke={2} />
              <span>Today</span>
            </button>
            <button
              type="button"
              className={`an-side-item${view === 'blindspot' ? ' active' : ''}`}
              onClick={() => {
                setView('blindspot');
                resetPaging();
              }}
            >
              <Icon name="shield" size={15} stroke={2} />
              <span>Blindspot</span>
            </button>
            <button
              type="button"
              className={`an-side-item${view === 'saved' ? ' active' : ''}`}
              onClick={() => {
                setView('saved');
                resetPaging();
              }}
            >
              <Icon name="book" size={15} stroke={2} />
              <span>Saved Stories</span>
              <span className="an-side-count mono">{savedIds.length}</span>
            </button>
            <Link href="/news/desk" className="an-side-item">
              <Icon name="doc" size={15} stroke={2} />
              <span>Editorial Gate</span>
            </Link>
          </div>

          <div className="an-side-group">
            <span className="an-side-heading">Special Coverage</span>
            <button
              type="button"
              className={`an-side-item${selectedRegion === 'all' ? ' active-subtle' : ''}`}
              onClick={() => {
                setSelectedRegion('all');
                resetPaging();
              }}
            >
              <span>All 8 Regions</span>
            </button>
            {EIGHT_TARGET_REGIONS.map((reg) => (
              <button
                key={reg.key}
                type="button"
                className={`an-side-item${selectedRegion === reg.label ? ' active' : ''}`}
                onClick={() => {
                  setSelectedRegion(reg.label);
                  setView('today');
                  resetPaging();
                }}
              >
                <span>{reg.label}</span>
              </button>
            ))}
          </div>

          <div className="an-side-group">
            <span className="an-side-heading">Editorial Lenses</span>
            <button
              type="button"
              className={`an-side-item${selectedLens === 'all' ? ' active-subtle' : ''}`}
              onClick={() => {
                setSelectedLens('all');
                resetPaging();
              }}
            >
              <span>All Perspectives</span>
              <span className="an-side-count mono">{allPerspectivesCount}</span>
            </button>
            {(Object.keys(EDITORIAL_LENS_LABELS) as EditorialLens[]).map((lens) => (
              <button
                key={lens}
                type="button"
                className={`an-side-item${selectedLens === lens ? ' active' : ''}`}
                onClick={() => {
                  setSelectedLens(lens);
                  resetPaging();
                }}
              >
                <span>{EDITORIAL_LENS_LABELS[lens]}</span>
                <span className="an-side-count mono">{lensCounts[lens] ?? 0}</span>
              </button>
            ))}
          </div>

          <div className="an-side-group an-side-disclosure">
            <label className="an-checkbox-label">
              <input
                type="checkbox"
                checked={includePublicBroadcasters}
                onChange={(e) => {
                  setIncludePublicBroadcasters(e.target.checked);
                  resetPaging();
                }}
              />
              <span>Include public / state-funded broadcasters (NPR, Al Jazeera, DW, France 24)</span>
            </label>
          </div>
        </aside>

        <main className="an-main">
          <div className="an-toolbar">
            <div className="an-toolbar-left">
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                aria-expanded={sidebarOpen}
                onClick={() => setSidebarOpen((v) => !v)}
              >
                <Icon name="layers" size={14} stroke={2} />
                <span>{sidebarOpen ? 'Hide Sidebar' : 'Sidebar'}</span>
              </button>
              <Link href="/" className="btn btn-quiet btn-sm">
                ← Ballots
              </Link>
            </div>
            <div className="an-toolbar-right">
              <Link href="/topics" className="btn btn-ghost btn-sm">
                8-Country Atlas (24)
              </Link>
              <a href="/news/feed.xml" className="btn btn-quiet btn-sm">
                RSS
              </a>
              <a href="/news/feed.json" className="btn btn-quiet btn-sm">
                JSON
              </a>
            </div>
          </div>

          <header className="an-masthead">
            <div>
              <h1 className="an-masthead-title">
                <span className="an-masthead-brand">UtP News</span>
                <span className="an-masthead-date">{formatMastheadDate(visibleCards[0]?.publishedAt)}</span>
              </h1>
              <p className="an-masthead-sub">
                Showing {visibleCards.length} of {filtered.length} stories
                {activeSourceCount > 0 ? ` across ${activeSourceCount} independent feeds` : ''}
                {failedSourceCount > 0 ? ` (${failedSourceCount} unreachable)` : ''} · Direct outlet citations &amp; coverage counts.
              </p>
            </div>
            <Link href="/news/desk" className="btn btn-primary btn-sm">
              Editorial Gate →
            </Link>
          </header>

          <div className="an-tier-tabs" role="tablist" aria-label="Source tier filter">
            {(Object.keys(TIER_LABELS) as Array<'all' | NewsTier>).map((key) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tier === key}
                className={`catchip${tier === key ? ' active' : ''}`}
                onClick={() => {
                  setTier(key);
                  resetPaging();
                }}
              >
                {TIER_LABELS[key]}
              </button>
            ))}
          </div>

          {publishedArticles.length > 0 && (
            <section className="an-published-banner" aria-label="Human-finalized editorial articles">
              <span className="an-kicker">Human Editorial Reports (CC-BY-4.0)</span>
              <div className="an-published-links">
                {publishedArticles.map((art) => (
                  <Link key={art.id} href={`/news/articles/${art.slug}`} className="an-published-pill">
                    <strong>{art.title}</strong>
                    <span className="mono">{art.citedSources.length} sources →</span>
                  </Link>
                ))}
              </div>
            </section>
          )}

          <section aria-labelledby="an-top-stories-heading" className="an-magazine-section">
            <div className="an-section-bar">
              <h2 id="an-top-stories-heading" className="an-section-title">
                {view === 'blindspot' ? 'Blindspot Stories' : view === 'saved' ? 'Saved Stories' : 'Top Stories'}
              </h2>
              {(selectedTopicSlug || selectedRegion !== 'all' || selectedLens !== 'all' || view !== 'today') && (
                <button
                  type="button"
                  className="btn btn-quiet btn-sm"
                  onClick={() => {
                    setView('today');
                    setSelectedRegion('all');
                    setSelectedLens('all');
                    setTier('all');
                    void handleTopicFilter(null);
                  }}
                >
                  Clear filters ×
                </button>
              )}
            </div>

            {filtered.length === 0 ? (
              <div className="empty" role="status">
                <p>
                  {view === 'blindspot'
                    ? 'No multi-outlet blindspot stories detected in the current window (requires 3+ outlets with left or right missing).'
                    : 'No stories match your current perspective or keyword filter.'}
                </p>
              </div>
            ) : (
              <>
                <div className="an-row1-grid">
                  {topRowCards.map((card) => (
                    <article key={card.id} className="an-card-vertical">
                      {renderCardDestination(
                        card,
                        <div className="an-card-media">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={card.imageUrl} alt="" loading="lazy" decoding="async" />
                          {card.isBlindspot && <span className="an-blindspot-tag">Blindspot</span>}
                          {card.isVideo && <span className="an-video-tag">Video</span>}
                        </div>,
                        'an-media-link',
                      )}
                      <div className="an-card-body">
                        <div className="an-outlet-row">
                          <span className="an-outlet-name">{card.sourceName}</span>
                          {card.lens && <span className="an-lens-pill">{EDITORIAL_LENS_LABELS[card.lens]}</span>}
                        </div>
                        <h3 className="an-headline-lg">
                          {renderCardDestination(card, card.title, 'an-headline-link')}
                        </h3>
                        {card.excerpt && <p className="an-excerpt">{card.excerpt}</p>}
                        <div className="an-card-foot">
                          {renderCardDestination(
                            card,
                            <span className="an-more-pill">
                              {card.totalSources > 1
                                ? `Compare ${card.totalSources} outlets`
                                : `More ${card.region} coverage`}
                            </span>,
                          )}
                          <div className="an-foot-meta">
                            <span>{formatRelativeOrDate(card.publishedAt)}</span>
                            <button
                              type="button"
                              className="an-save-btn"
                              aria-pressed={savedIds.includes(card.id)}
                              aria-label={savedIds.includes(card.id) ? 'Unsave story' : 'Save story'}
                              onClick={() => toggleSave(card.id)}
                            >
                              {savedIds.includes(card.id) ? '★' : '☆'}
                            </button>
                          </div>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>

                {splitRowCards.length > 0 && (
                  <div className="an-row2-split">
                    {splitRowCards.map((card) => (
                      <article key={card.id} className="an-card-split">
                        {renderCardDestination(
                          card,
                          <div className="an-split-media">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={card.imageUrl} alt="" loading="lazy" decoding="async" />
                          </div>,
                          'an-split-media-wrap',
                        )}
                        <div className="an-split-body">
                          <div className="an-outlet-row">
                            <span className="an-outlet-name">{card.sourceName}</span>
                            {card.lens && <span className="an-lens-pill">{EDITORIAL_LENS_LABELS[card.lens]}</span>}
                          </div>
                          <h3 className="an-headline-md">
                            {renderCardDestination(card, card.title, 'an-headline-link')}
                          </h3>
                          {card.excerpt && <p className="an-excerpt">{card.excerpt}</p>}
                          <div className="an-card-foot">
                            <span>
                              {formatRelativeOrDate(card.publishedAt)}
                              {card.totalSources > 1 ? ` · ${card.totalSources} sources` : ''}
                            </span>
                            <div className="an-foot-meta">
                              <a href={card.url} target="_blank" rel="noopener noreferrer" className="an-source-ext">
                                Source ↗
                              </a>
                              <button
                                type="button"
                                className="an-save-btn"
                                aria-pressed={savedIds.includes(card.id)}
                                aria-label={savedIds.includes(card.id) ? 'Unsave story' : 'Save story'}
                                onClick={() => toggleSave(card.id)}
                              >
                                {savedIds.includes(card.id) ? '★' : '☆'}
                              </button>
                            </div>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                )}

                <div className="an-topic-pills" role="navigation" aria-label="Topic filters">
                  <button
                    type="button"
                    className={`catchip${selectedTopicSlug === null ? ' active' : ''}`}
                    onClick={() => void handleTopicFilter(null)}
                  >
                    All Priority Topics
                  </button>
                  {REGIONAL_PRIORITY_TOPICS.slice(0, 12).map((t) => (
                    <button
                      key={t.slug}
                      type="button"
                      className={`catchip${selectedTopicSlug === t.slug ? ' active' : ''}`}
                      onClick={() => void handleTopicFilter(t.slug)}
                    >
                      + {t.regionLabel}: {t.category}
                    </button>
                  ))}
                </div>

                {streamCards.length > 0 && (
                  <div className="an-stream-grid">
                    {streamCards.map((card) => (
                      <article key={card.id} className="an-card-compact">
                        <div className="an-outlet-row">
                          <span className="an-outlet-name">{card.sourceName}</span>
                          <span className="an-region-label">· {card.region}</span>
                        </div>
                        <h3 className="an-headline-sm">
                          {renderCardDestination(card, card.title, 'an-headline-link')}
                        </h3>
                        {card.excerpt && <p className="an-excerpt-sm">{card.excerpt}</p>}
                        <div className="an-card-foot">
                          <span>
                            {formatRelativeOrDate(card.publishedAt)}
                            {card.totalSources > 1 ? ` · ${card.totalSources} outlets` : ''}
                          </span>
                          <div className="an-foot-meta">
                            {card.storyUuid ? (
                              <Link href={`/news/stories/${card.storyUuid}`} className="an-source-ext">
                                Coverage →
                              </Link>
                            ) : (
                              <a href={card.url} target="_blank" rel="noopener noreferrer" className="an-source-ext">
                                {card.isVideo ? 'Watch ↗' : 'Read ↗'}
                              </a>
                            )}
                            <Link
                              href={`/propose?title=${encodeURIComponent(card.title)}&sourceUrl=${encodeURIComponent(card.url)}`}
                              className="an-source-ext"
                            >
                              Propose →
                            </Link>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </>
            )}

            {(nextCursor || visibleCount < filtered.length) && (
              <div className="pm-load-more-row">
                {nextCursor ? (
                  <button
                    type="button"
                    className="btn btn-ghost"
                    disabled={loadingMore}
                    onClick={() => void loadMoreStoredStories()}
                  >
                    {loadingMore ? 'Loading stories…' : 'Load next 20 stories'}
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => setVisibleCount((c) => c + STORIES_PER_PAGE)}
                  >
                    Load more stories ({filtered.length - visibleCount} remaining)
                  </button>
                )}
              </div>
            )}
          </section>
        </main>
      </div>
    </div>
  );
}
