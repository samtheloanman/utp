'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AnonymousOpinionBox, VoteSurfaceBadge } from '@/components/ballot/AnonymousOpinionBox';
import { TopBar, fmt, type Ballot } from '@/components/ui/Shared';
import { Icon } from '@/components/ui/icons';
import { SignInModal } from '@/components/auth/SignInModal';
import { useBallotVoting } from '@/lib/useBallotVoting';
import type { Cohort } from '@/lib/pendingVote';
import { Comments } from '@/components/issue/Comments';
import { CommunityIssueDetail } from '@/components/issue/CommunityIssueDetail';
import { ShareButton } from '@/components/share/ShareButton';
import { IssueAnalysisPanel } from '@/components/issue/IssueAnalysisPanel';
import { CivicChatPanel } from '@/components/chat/CivicChatPanel';
import { buildFallbackBallotAnalysis } from '@/lib/civic/issueAnalysis';
import { REGIONAL_PRIORITY_TOPICS } from '@/data/regionalPriorityTopics';
import { HERO_VIDEO_REELS, buildPrivacyEnhancedEmbedUrl } from '@/data/heroVideoReels';
import { buildCoverage } from '@/lib/stories/coverage';
import type { StoryCoverage, StoryDto, StoryPage } from '@/lib/stories/types';
import { GroundCoverageRail, GroundLeftRail, GroundLensExcerpts } from '@/components/news/GroundDetailShell';

const COHORT_LABEL: Record<Cohort, string> = {
  global: 'Global',
  in_country: 'In-Country',
  displaced_diaspora: 'Displaced / Diaspora',
};

const EMPTY_COVERAGE: StoryCoverage = {
  totalSources: 0,
  countsByLens: { left: 0, center: 0, right: 0, independent: 0 },
  outletsByLens: { left: [], center: [], right: [], independent: [] },
  rawExcerptsByLens: { left: [], center: [], right: [], independent: [] },
  isBlindspot: false,
};

/** Ground News 3-column detail page for one priority ballot: coverage lens excerpts, cohort voting, and 1-level reply thread. */
export function BallotDetail({ id }: { id: string }) {
  const router = useRouter();
  const [ballot, setBallot] = useState<Ballot | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'missing' | 'error'>('loading');
  const [cohort, setCohort] = useState<Cohort>('global');
  const [relatedStories, setRelatedStories] = useState<StoryDto[]>([]);
  const [saved, setSaved] = useState(false);

  const regionalTopic = useMemo(
    () => REGIONAL_PRIORITY_TOPICS.find((t) => t.id === id) ?? null,
    [id],
  );

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/ballot/list?id=${encodeURIComponent(id)}`);
      if (!res.ok) {
        setState('error');
        return;
      }
      const found: Ballot | undefined = (await res.json()).ballots?.[0];
      setBallot(found ?? null);
      setState(found ? 'ready' : 'missing');
    } catch {
      setState('error');
    }
  }, [id]);

  const { userVotes, voteError, vote, signInOpen, closeSignIn } = useBallotVoting(load);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!regionalTopic) return;
    let active = true;
    fetch(`/api/stories?topic=${encodeURIComponent(regionalTopic.slug)}&limit=12`)
      .then((r) => (r.ok ? r.json() : { stories: [] }))
      .then((page: StoryPage) => {
        if (active && Array.isArray(page.stories)) setRelatedStories(page.stories);
      })
      .catch(() => {
        // Optional story coverage leaves EMPTY_COVERAGE cleanly
      });
    return () => {
      active = false;
    };
  }, [regionalTopic]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem('utp:savedBallots');
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) setSaved(arr.includes(id));
      }
    } catch {
      // Ignore storage access restrictions
    }
  }, [id]);

  const toggleSave = () => {
    setSaved((prev) => {
      const next = !prev;
      try {
        const raw = window.localStorage.getItem('utp:savedBallots');
        const list: string[] = raw ? JSON.parse(raw) : [];
        const updated = next ? Array.from(new Set([...list, id])) : list.filter((x) => x !== id);
        window.localStorage.setItem('utp:savedBallots', JSON.stringify(updated));
      } catch {
        // Ignore storage write error
      }
      return next;
    });
  };

  const coverage = useMemo<StoryCoverage>(() => {
    if (relatedStories.length === 0) return EMPTY_COVERAGE;
    return buildCoverage(
      relatedStories.map((s) => ({
        source_id: s.sourceId,
        url: s.url,
        title: s.title,
        raw_excerpt: s.rawExcerpt,
      })),
    );
  }, [relatedStories]);

  const relatedClip = useMemo(() => {
    const rk = regionalTopic?.regionKey;
    if (rk === 'usa') return HERO_VIDEO_REELS[1].sourceClips[0];
    if (rk === 'ukraine' || rk === 'russia') return HERO_VIDEO_REELS[2].sourceClips[0];
    if (rk === 'iran' || rk === 'palestine' || rk === 'israel') return HERO_VIDEO_REELS[3].sourceClips[0];
    if (rk === 'china' || rk === 'india') return HERO_VIDEO_REELS[4].sourceClips[0];
    return null;
  }, [regionalTopic]);

  const myVote = userVotes[id];
  const cohortTotal = ballot?.cohort_totals[cohort] ?? 0;
  const total = ballot ? ballot.options.reduce((sum, o) => sum + o.vote_count, 0) : 0;

  if (state === 'missing') return <CommunityIssueDetail id={id} />;

  return (
    <div className="app">
      <TopBar onHome={() => router.push('/')} />

      <div className="gn-three-col">
        <GroundLeftRail />

        <main className="gn-center-col">
          <div className="gn-meta-bar">
            <div className="gn-meta-text">
              <Link href="/" className="backlink" style={{ margin: 0, padding: 0 }}>
                <Icon name="arrowLeft" size={15} stroke={2} /> All topics
              </Link>
              {ballot && (
                <>
                  <span aria-hidden="true">•</span>
                  <span>{regionalTopic?.regionLabel ?? ballot.category}</span>
                  <span aria-hidden="true">•</span>
                  <span>Published {new Date(ballot.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })}</span>
                </>
              )}
            </div>

            {ballot && (
              <div className="gn-action-icons">
                <button type="button" className="btn btn-ghost btn-sm" aria-pressed={saved} onClick={toggleSave}>
                  {saved ? '★ Saved' : '☆ Save'}
                </button>
                <ShareButton issueId={ballot.id} title={ballot.title} />
              </div>
            )}
          </div>

          {state === 'loading' && <p>Loading…</p>}
          {state === 'error' && <p role="alert" className="vote-error">This topic could not be loaded. Try again.</p>}

          {ballot && (
            <>
              <div style={{ marginBottom: 8 }}>
                <VoteSurfaceBadge surface="opinion" />
              </div>
              <h1 className="gn-story-h1">{ballot.title}</h1>
              {ballot.description && <p className="lede" style={{ margin: '0 0 16px' }}>{ballot.description}</p>}

              <GroundLensExcerpts
                coverage={coverage}
                contextTitle={ballot.title}
                provenanceNote={
                  coverage.totalSources > 0
                    ? `Matched wire excerpts (${coverage.totalSources} ${coverage.totalSources === 1 ? 'outlet' : 'outlets'})`
                    : 'Primary record & ballot briefing'
                }
              />

              <section className="panel panel-pad" style={{ marginTop: 18 }} aria-label="Cast your priority ballot vote">
                <div className="cohort-selector" style={{ marginTop: 0 }}>
                  <label>
                    <Icon name="users" size={13} stroke={1.9} /> Perspective:
                    <select value={cohort} onChange={(e) => setCohort(e.target.value as Cohort)}>
                      {(Object.keys(COHORT_LABEL) as Cohort[]).map((c) => (
                        <option key={c} value={c}>{COHORT_LABEL[c]}</option>
                      ))}
                    </select>
                  </label>
                  <span>{fmt(cohortTotal)} of {fmt(total)} votes in this perspective</span>
                </div>

                {voteError && <p role="alert" className="vote-error">{voteError}</p>}
                {myVote && !voteError && (
                  <p role="status" className="vote-ok">
                    Your vote is recorded. Pick another option to change it.
                  </p>
                )}

                <div className="ballot-options">
                  {ballot.options.map((option) => {
                    const count = option.cohort_counts?.[cohort] ?? 0;
                    const share = cohortTotal > 0 ? Math.round((count / cohortTotal) * 100) : 0;
                    const selected = myVote?.optionId === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        aria-pressed={selected}
                        className={`ballot-opt ${selected ? 'selected' : ''}`}
                        onClick={() => vote(ballot.id, option.id, cohort)}
                      >
                        <span className="opt-fill" style={{ width: share + '%' }} aria-hidden="true" />
                        <span className="opt-text">{option.option_text}</span>
                        <span className="opt-count">{share}% · {fmt(count)}</span>
                      </button>
                    );
                  })}
                </div>

                <AnonymousOpinionBox
                  ballotKey={ballot.id}
                  options={ballot.options.map((o) => ({ key: o.option_key, label: o.option_text }))}
                  isClosed={Boolean(ballot.closes_at && new Date(ballot.closes_at).getTime() <= Date.now())}
                />

                {ballot.closes_at && (
                  <p className="deadline" style={{ marginTop: 10 }}>
                    <Icon name="clock" size={13} stroke={1.9} /> Closes {new Date(ballot.closes_at).toLocaleDateString()}
                  </p>
                )}
              </section>

              {relatedClip && (
                <section className="gn-media-section" aria-label="Podcasts and video briefings">
                  <h2 className="gn-section-h2">Podcasts &amp; Video Briefings</h2>
                  <div className="reel-embed-frame">
                    <iframe
                      title={`${relatedClip.outlet} — ${relatedClip.title}`}
                      src={buildPrivacyEnhancedEmbedUrl(relatedClip)}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                      referrerPolicy="strict-origin-when-cross-origin"
                    />
                  </div>
                  <p className="gn-media-caption">
                    Timestamped source clip: <strong>{relatedClip.outlet}</strong> ({relatedClip.showOrHost}) — {relatedClip.claimSummary}
                  </p>
                </section>
              )}

              <div style={{ marginTop: 20 }}>
                <IssueAnalysisPanel
                  issueId={ballot.id}
                  title={ballot.title}
                  description={ballot.description}
                  initialAnalysis={ballot.ai_analysis ?? buildFallbackBallotAnalysis(ballot.title, ballot.description)}
                />
              </div>

              <CivicChatPanel
                context={{
                  issueId: ballot.id,
                  title: ballot.title,
                  summary: ballot.ai_analysis?.summary ?? ballot.description ?? undefined,
                  sources: ballot.ai_analysis?.sources?.map((s) => ({ name: s.name, url: s.url })),
                }}
              />

              <Comments proposalId={ballot.id} />
            </>
          )}
        </main>

        <GroundCoverageRail
          coverage={coverage}
          primarySourceId={relatedStories[0]?.sourceId ?? regionalTopic?.regionalSourceIds[0]}
          primarySourceName={relatedStories[0]?.sourceName}
          updatedAt={relatedStories[0]?.updatedAt ?? ballot?.created_at}
        >
          {regionalTopic && (
            <div className="gn-card">
              <h2 className="gn-card-title">Primary Record Filings</h2>
              <ul className="gn-ref-list">
                {regionalTopic.primaryReferences.map((ref) => (
                  <li key={ref}>{ref}</li>
                ))}
              </ul>
            </div>
          )}
        </GroundCoverageRail>
      </div>

      <SignInModal open={signInOpen} onClose={closeSignIn} />
    </div>
  );
}
