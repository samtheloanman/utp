'use client';

import React, { Suspense, useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { TopBar, BallotCard, Ballot } from '@/components/ui/Shared';
import { Icon } from '@/components/ui/icons';
import { HeroVideoReelSlider } from '@/components/ui/HeroVideoReelSlider';
import { PolymarketHeroRail } from '@/components/home/PolymarketHeroRail';
import gsap from 'gsap';
import { useBallotVoting } from '@/lib/useBallotVoting';
import { SignInModal } from '@/components/auth/SignInModal';
import { CommunityFeed } from '@/components/issue/CommunityFeed';

const INITIAL_BALLOT_CAP = 20;
const BOOKMARKS_KEY = 'utp:savedBallots';

const TOP_STRIP_CHIPS = [
  { key: 'Trending', label: 'Trending' },
  { key: 'Breaking', label: 'Breaking' },
  { key: 'Live', label: 'Live', liveDot: true },
  { key: 'All', label: 'All' },
  { key: 'USA', label: 'USA' },
  { key: 'China', label: 'China' },
  { key: 'Ukraine', label: 'Ukraine' },
  { key: 'Russia', label: 'Russia' },
  { key: 'India', label: 'India' },
  { key: 'Iran', label: 'Iran' },
  { key: 'Palestine', label: 'Palestine' },
  { key: 'Israel', label: 'Israel' },
  { key: 'Tech', label: 'Tech' },
  { key: 'Economy', label: 'Economy' },
  { key: 'Law', label: 'Law' },
] as const;

const REGION_CHIPS = new Set(['USA', 'China', 'Ukraine', 'Russia', 'India', 'Iran', 'Palestine', 'Israel']);

function matchesChip(ballot: Ballot, chip: string): boolean {
  if (chip === 'All' || chip === 'Trending' || chip === 'Breaking') return true;
  if (chip === 'Live') {
    return !ballot.closes_at || new Date(ballot.closes_at).getTime() > Date.now();
  }
  if (REGION_CHIPS.has(chip)) {
    return ballot.title.toLowerCase().startsWith(chip.toLowerCase() + ':') ||
      ballot.title.toLowerCase().includes(chip.toLowerCase());
  }
  if (chip === 'Tech') return ballot.category === 'Technology';
  if (chip === 'Economy') return ballot.category === 'Economy';
  if (chip === 'Law') return ballot.category === 'Governance' || ballot.category === 'Rights';
  return ballot.category === chip;
}

function UrlQuerySync({ onSync }: { onSync: (q: string) => void }) {
  const searchParams = useSearchParams();
  const urlQuery = searchParams?.get('q');
  const hadUrlQueryRef = useRef(false);

  useEffect(() => {
    const effective =
      typeof urlQuery === 'string'
        ? urlQuery
        : typeof window !== 'undefined'
          ? new URLSearchParams(window.location.search).get('q')
          : null;

    if (effective !== null) {
      hadUrlQueryRef.current = true;
      onSync(effective);
    } else if (hadUrlQueryRef.current) {
      hadUrlQueryRef.current = false;
      onSync('');
    }
  }, [urlQuery, onSync]);

  return null;
}

export default function FeedView() {
  const router = useRouter();
  const [ballots, setBallots] = useState<Ballot[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState('All');
  const [sortBy, setSortBy] = useState<'trending' | 'newest'>('trending');
  const [savedOnly, setSavedOnly] = useState(false);
  const [savedIds, setSavedIds] = useState<string[]>([]);
  const [visibleCount, setVisibleCount] = useState(INITIAL_BALLOT_CAP);

  const syncUrlQuery = useCallback((nextQ: string) => {
    setQuery(nextQ);
    setVisibleCount(INITIAL_BALLOT_CAP);
  }, []);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(BOOKMARKS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setSavedIds(parsed.filter((x): x is string => typeof x === 'string'));
      }
    } catch {
      // Ignore storage access restrictions
    }
  }, []);

  const toggleBookmark = useCallback((ballotId: string) => {
    setSavedIds((prev) => {
      const next = prev.includes(ballotId) ? prev.filter((id) => id !== ballotId) : [...prev, ballotId];
      try {
        window.localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage write failure
      }
      return next;
    });
  }, []);

  useEffect(() => {
    if (loading) return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    if (typeof document !== 'undefined' && document.querySelectorAll('.intro-elem > *').length === 0) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        '.intro-elem > *',
        { y: 8, opacity: 0.94 },
        { y: 0, opacity: 1, duration: 0.25, stagger: 0.025, ease: 'power2.out', clearProps: 'opacity,transform' },
      );
    });
    return () => ctx.revert();
  }, [loading]);

  useEffect(() => {
    const r = document.documentElement;
    r.setAttribute('data-palette', 'civic');
    r.setAttribute('data-density', 'compact');
    r.setAttribute('data-display', 'grotesk');
    r.setAttribute('data-photos', 'on');
  }, []);

  async function loadBallots() {
    try {
      // 50 is the route's maximum; its default of 20 hides older open ballots.
      const res = await fetch('/api/ballot/list?limit=50');
      if (res.ok) {
        const data = await res.json();
        setBallots(data.ballots || []);
      }
    } catch (e) {
      console.error('Failed to load ballots', e);
    } finally {
      setLoading(false);
    }
  }

  const { userVotes, voteError, vote: onVote, signInOpen, closeSignIn } = useBallotVoting(loadBallots);

  useEffect(() => {
    void loadBallots();
  }, []);

  const dynamicCategories = useMemo(() => {
    const cats = new Set(ballots.map((b) => b.category));
    return ['All', ...Array.from(cats).sort()];
  }, [ballots]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = ballots.filter((b) => {
      if (savedOnly && !savedIds.includes(b.id)) return false;
      if (!matchesChip(b, cat)) return false;
      if (!q) return true;
      return (b.title + ' ' + b.category + ' ' + (b.description ?? '')).toLowerCase().includes(q);
    });

    if (cat === 'Breaking' || sortBy === 'newest') {
      return [...list].sort((a, b) => b.created_at.localeCompare(a.created_at));
    }
    if (cat === 'Trending') {
      return [...list].sort((a, b) => {
        const va = a.options.reduce((s, o) => s + o.vote_count, 0);
        const vb = b.options.reduce((s, o) => s + o.vote_count, 0);
        return vb - va;
      });
    }
    return list;
  }, [ballots, cat, query, savedOnly, savedIds, sortBy]);

  const visibleBallots = useMemo(() => filtered.slice(0, visibleCount), [filtered, visibleCount]);

  const selectChip = (nextChip: string) => {
    setCat(nextChip);
    setVisibleCount(INITIAL_BALLOT_CAP);
  };

  const goHome = () => {
    setQuery('');
    setCat('All');
    setSavedOnly(false);
    setVisibleCount(INITIAL_BALLOT_CAP);
    if (typeof window !== 'undefined' && window.location.search.includes('q=')) {
      router.push('/');
    }
  };

  const totalVoices = useMemo(
    () => ballots.reduce((s, b) => s + b.options.reduce((sum, o) => sum + o.vote_count, 0), 0),
    [ballots],
  );

  return (
    <div className="app">
      <Suspense fallback={null}>
        <UrlQuerySync onSync={syncUrlQuery} />
      </Suspense>
      <TopBar
        query={query}
        onQuery={(v) => {
          setQuery(v);
          setVisibleCount(INITIAL_BALLOT_CAP);
        }}
        onHome={goHome}
      />

      {!loading && (
        <div className="pm-catstrip" role="navigation" aria-label="Topic and region filters">
          <div className="pm-catstrip-inner">
            {TOP_STRIP_CHIPS.map((chip) => {
              const active = cat === chip.key;
              return (
                <button
                  key={chip.key}
                  type="button"
                  className={`pm-strip-tab${active ? ' active' : ''}`}
                  aria-pressed={active}
                  onClick={() => selectChip(chip.key)}
                >
                  {'liveDot' in chip && chip.liveDot && <span className="live-dot" aria-hidden="true" />}
                  <span>{chip.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="wrap pm-home-wrap">
        {loading && (
          <div className="section-head">
            <h2>Loading priority topics…</h2>
          </div>
        )}

        {!loading && (
          <>
            <div className="pm-hero-row">
              <HeroVideoReelSlider ballotCount={ballots.length} totalVoices={totalVoices} />
              <PolymarketHeroRail ballots={ballots} />
            </div>

            {ballots.length === 0 ? (
              <div className="empty">
                <p>No priority topics seeded yet.</p>
              </div>
            ) : (
              <section aria-labelledby="priority-topics-heading" className="pm-markets-section">
                <div className="pm-markets-head">
                  <div className="pm-markets-title-group">
                    <h2 id="priority-topics-heading">Priority Topics</h2>
                    <span className="sub">
                      All topics &amp; ballots · {filtered.length} {filtered.length === 1 ? 'topic' : 'topics'}
                      {cat !== 'All' ? ` · ${cat}` : ''}
                      {query ? ` · "${query}"` : ''}
                    </span>
                  </div>

                  <div className="pm-markets-controls">
                    <div className="pm-inline-search">
                      <Icon name="search" size={14} stroke={2} />
                      <input
                        type="search"
                        value={query}
                        onChange={(e) => {
                          setQuery(e.target.value);
                          setVisibleCount(INITIAL_BALLOT_CAP);
                        }}
                        placeholder="Filter ballots…"
                        aria-label="Filter ballots"
                      />
                    </div>

                    <select
                      className="pm-sort-select"
                      aria-label="Sort ballots"
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as 'trending' | 'newest')}
                    >
                      <option value="trending">Sort: Activity</option>
                      <option value="newest">Sort: Newest</option>
                    </select>

                    <button
                      type="button"
                      className={`catchip${savedOnly ? ' active' : ''}`}
                      aria-pressed={savedOnly}
                      onClick={() => {
                        setSavedOnly((v) => !v);
                        setVisibleCount(INITIAL_BALLOT_CAP);
                      }}
                    >
                      ★ Saved ({savedIds.length})
                    </button>
                  </div>
                </div>

                <div className="pm-subpills" role="group" aria-label="Category pills">
                  {dynamicCategories.map((c) => (
                    <button
                      key={c}
                      type="button"
                      className={`catchip${cat === c ? ' active' : ''}`}
                      onClick={() => selectChip(c)}
                    >
                      {c}
                    </button>
                  ))}
                </div>

                {voteError && <p role="alert" className="vote-error">{voteError}</p>}

                {visibleBallots.length === 0 ? (
                  <div className="empty" role="status">
                    <p>No topics match your current filter.</p>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={goHome}>
                      Reset filters
                    </button>
                  </div>
                ) : (
                  <div className="pm-market-grid">
                    {visibleBallots.map((ballot, idx) => (
                      <BallotCard
                        key={ballot.id}
                        ballot={ballot}
                        userVote={userVotes[ballot.id] || null}
                        onVote={onVote}
                        bookmarked={savedIds.includes(ballot.id)}
                        onToggleBookmark={toggleBookmark}
                        deferred={idx >= 8}
                      />
                    ))}
                  </div>
                )}

                {visibleCount < filtered.length && (
                  <div className="pm-load-more-row">
                    <button
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => setVisibleCount((c) => c + INITIAL_BALLOT_CAP)}
                    >
                      Load more topics ({filtered.length - visibleCount} remaining)
                    </button>
                  </div>
                )}
              </section>
            )}

            <CommunityFeed />
          </>
        )}
      </div>
      <SignInModal open={signInOpen} onClose={closeSignIn} />
    </div>
  );
}
