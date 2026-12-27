'use client';

import React, { useState, useMemo, useEffect } from 'react';
import { TopBar, BallotCard, Ballot } from '@/components/ui/Shared';
import { Icon } from '@/components/ui/icons';
import { HeroVideoReelSlider } from '@/components/ui/HeroVideoReelSlider';
import gsap from 'gsap';
import { useBallotVoting } from '@/lib/useBallotVoting';
import { SignInModal } from '@/components/auth/SignInModal';
import { CommunityFeed } from '@/components/issue/CommunityFeed';

export default function FeedView() {
  const [ballots, setBallots] = useState<Ballot[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState('All');

  useEffect(() => {
    if (loading) return;
    if (typeof document !== 'undefined' && document.querySelectorAll('.intro-elem > *').length === 0) return;
    const ctx = gsap.context(() => {
      gsap.fromTo('.intro-elem > *',
        { y: 30, opacity: 0 },
        { y: 0, opacity: 1, duration: 1, stagger: 0.1, ease: 'power3.out', delay: 0.2 }
      );
    });
    return () => ctx.revert();
  }, [loading]);

  useEffect(() => {
    const r = document.documentElement;
    r.setAttribute('data-palette', 'civic');
    r.setAttribute('data-density', 'comfortable');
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
    loadBallots();
  }, []);

  const categories = useMemo(() => {
    const cats = new Set(ballots.map((b) => b.category));
    return ['All', ...Array.from(cats).sort()];
  }, [ballots]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ballots.filter((b) =>
      (cat === 'All' || b.category === cat) &&
      (!q || (b.title + ' ' + b.category).toLowerCase().includes(q))
    );
  }, [ballots, cat, query]);

  const goHome = () => {
    setQuery('');
    setCat('All');
  };

  const totalVoices = useMemo(() => ballots.reduce((s, b) => s + b.options.reduce((sum, o) => sum + o.vote_count, 0), 0), [ballots]);

  return (
    <div className="app">
      <TopBar
        query={query}
        onQuery={(v) => setQuery(v)}
        onHome={goHome}
      />

      <div className="catrow">
        <span className="catrow-lead"><Icon name="filter" size={14} stroke={1.9} /></span>
        {categories.map((c) => (
          <button key={c} className={'catchip' + (cat === c ? ' active' : '')} onClick={() => setCat(c)}>{c}</button>
        ))}
      </div>

      <div className="wrap">
        {ballots.length === 0 && !loading && (
          <div style={{ marginBottom: '2rem' }}>
            <HeroVideoReelSlider ballotCount={0} totalVoices={0} />
            <div className="empty">
              <p>No priority topics seeded yet.</p>
            </div>
          </div>
        )}

        {!loading && ballots.length > 0 && (
          <>
            <HeroVideoReelSlider ballotCount={ballots.length} totalVoices={totalVoices} />

            <div className="section-head">
              <h2>Priority Topics</h2>
              <span className="sub">{filtered.length} {filtered.length === 1 ? 'topic' : 'topics'}{cat !== 'All' ? ' · ' + cat : ''}{query ? ' · "' + query + '"' : ''}</span>
            </div>

            {voteError && <p role="alert" className="vote-error">{voteError}</p>}

            <div className="feed-grid">
              {filtered.map((ballot) => (
                <BallotCard
                  key={ballot.id}
                  ballot={ballot}
                  userVote={userVotes[ballot.id] || null}
                  onVote={onVote}
                />
              ))}
            </div>
          </>
        )}

        {!loading && <CommunityFeed />}

        {loading && (
          <div className="section-head">
            <h2>Loading priority topics…</h2>
          </div>
        )}
      </div>
      <SignInModal open={signInOpen} onClose={closeSignIn} />
    </div>
  );
}