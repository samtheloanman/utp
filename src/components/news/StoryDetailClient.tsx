'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { StoryDto } from '@/lib/stories/types';
import { NEWS_SOURCES } from '@/lib/news/sources';
import { safeHref } from '@/lib/news/syndication';
import { REGIONAL_PRIORITY_TOPICS } from '@/data/regionalPriorityTopics';
import { HERO_VIDEO_REELS, buildPrivacyEnhancedEmbedUrl } from '@/data/heroVideoReels';
import { BallotCard, TopBar, type Ballot } from '@/components/ui/Shared';
import { SignInModal } from '@/components/auth/SignInModal';
import { useBallotVoting } from '@/lib/useBallotVoting';
import { Comments } from '@/components/issue/Comments';
import { GroundCoverageRail, GroundLeftRail, GroundLensExcerpts } from './GroundDetailShell';

const SAVED_STORIES_KEY = 'utp:savedStories';

const YOUTUBE_WATCH_HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
]);

export function extractYouTubeEmbed(rawUrl: string): string | null {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    const host = u.hostname.toLowerCase();
    if (YOUTUBE_WATCH_HOSTS.has(host)) {
      const v = u.searchParams.get('v');
      if (v && /^[A-Za-z0-9_-]{11}$/.test(v)) {
        return `https://www.youtube-nocookie.com/embed/${v}?rel=0&modestbranding=1`;
      }
      const embedMatch = u.pathname.match(/^\/embed\/([A-Za-z0-9_-]{11})(?:\/|$)/);
      if (embedMatch) {
        return `https://www.youtube-nocookie.com/embed/${embedMatch[1]}?rel=0&modestbranding=1`;
      }
    }
    if (host === 'youtu.be') {
      const v = u.pathname.replace(/^\//, '');
      if (/^[A-Za-z0-9_-]{11}$/.test(v)) {
        return `https://www.youtube-nocookie.com/embed/${v}?rel=0&modestbranding=1`;
      }
    }
    return null;
  } catch {
    return null;
  }
}

export function StoryDetailClient({ story }: { story: StoryDto }) {
  const [linkedBallot, setLinkedBallot] = useState<Ballot | null>(null);
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);

  const sourceMeta = useMemo(() => NEWS_SOURCES.find((s) => s.id === story.sourceId), [story.sourceId]);

  const matchedTopic = useMemo(() => {
    if (story.topicSlug) {
      return REGIONAL_PRIORITY_TOPICS.find((t) => t.slug === story.topicSlug) ?? null;
    }
    const hay = `${story.title} ${story.rawExcerpt}`.toLowerCase();
    return (
      REGIONAL_PRIORITY_TOPICS.find((t) => t.keywords.filter((k) => hay.includes(k)).length >= 2) ?? null
    );
  }, [story.topicSlug, story.title, story.rawExcerpt]);

  const loadLinkedBallot = useCallback(async () => {
    if (!matchedTopic) return;
    try {
      const res = await fetch(`/api/ballot/list?id=${encodeURIComponent(matchedTopic.id)}`);
      if (res.ok) {
        const data = (await res.json()) as { ballots?: Ballot[] };
        setLinkedBallot(data.ballots?.[0] ?? null);
      }
    } catch {
      // Optional linked ballot degrades quietly on network error
    }
  }, [matchedTopic]);

  const { userVotes, voteError, vote, signInOpen, closeSignIn } = useBallotVoting(loadLinkedBallot);

  useEffect(() => {
    void loadLinkedBallot();
  }, [loadLinkedBallot]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(SAVED_STORIES_KEY);
      if (raw) {
        const arr = JSON.parse(raw);
        if (Array.isArray(arr)) setSaved(arr.includes(story.id));
      }
    } catch {
      // Ignore storage access errors
    }
  }, [story.id]);

  const toggleSave = () => {
    setSaved((prev) => {
      const next = !prev;
      try {
        const raw = window.localStorage.getItem(SAVED_STORIES_KEY);
        const list: string[] = raw ? JSON.parse(raw) : [];
        const updated = next
          ? Array.from(new Set([...list, story.id]))
          : list.filter((x) => x !== story.id);
        window.localStorage.setItem(SAVED_STORIES_KEY, JSON.stringify(updated));
      } catch {
        // Ignore storage write errors
      }
      return next;
    });
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API unavailable
    }
  };

  const directYouTubeEmbed = extractYouTubeEmbed(story.url);
  const relatedFairUseClip = useMemo(() => {
    if (directYouTubeEmbed) return null;
    const region = matchedTopic?.regionKey ?? '';
    if (region === 'usa') return HERO_VIDEO_REELS[1].sourceClips[0];
    if (region === 'ukraine' || region === 'russia') return HERO_VIDEO_REELS[2].sourceClips[0];
    if (region === 'iran' || region === 'palestine' || region === 'israel') return HERO_VIDEO_REELS[3].sourceClips[0];
    if (region === 'china' || region === 'india') return HERO_VIDEO_REELS[4].sourceClips[0];
    return null;
  }, [directYouTubeEmbed, matchedTopic]);

  const originalHref = safeHref(story.url);
  const publishedDate = new Date(story.publishedAt).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
  const updatedDate = new Date(story.updatedAt).toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'UTC',
  });

  return (
    <div className="app">
      <TopBar />

      <div className="gn-three-col">
        <GroundLeftRail />

        <main className="gn-center-col">
          <div className="gn-meta-bar">
            <div className="gn-meta-text">
              <span>Published {publishedDate}</span>
              <span aria-hidden="true">•</span>
              <span>{matchedTopic?.regionLabel ?? sourceMeta?.region ?? 'Global'}</span>
              <span aria-hidden="true">•</span>
              <span>Updated {updatedDate} UTC</span>
            </div>

            <div className="gn-action-icons">
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => void copyLink()}>
                {copied ? 'Copied ✓' : 'Copy Link'}
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                aria-pressed={saved}
                onClick={toggleSave}
              >
                {saved ? '★ Saved' : '☆ Save'}
              </button>
              {originalHref && (
                <a
                  href={originalHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-primary btn-sm"
                >
                  Read {story.sourceName} ↗
                </a>
              )}
            </div>
          </div>

          {story.isBlindspot && (
            <div className="gn-blindspot-alert" role="status">
              <strong>Blindspot Story:</strong> Covered by {story.totalSources} outlets with one political side absent.
            </div>
          )}

          <h1 className="gn-story-h1">{story.title}</h1>

          <GroundLensExcerpts
            coverage={story}
            contextTitle={story.title}
            provenanceNote={`Unedited outlet excerpts (${story.totalSources} ${story.totalSources === 1 ? 'source' : 'sources'})`}
          />

          {(directYouTubeEmbed || relatedFairUseClip) && (
            <section className="gn-media-section" aria-label="Podcasts and video briefings">
              <h2 className="gn-section-h2">Podcasts &amp; Video Coverage</h2>
              <div className="reel-embed-frame">
                <iframe
                  title={directYouTubeEmbed ? story.title : `${relatedFairUseClip!.outlet} — ${relatedFairUseClip!.title}`}
                  src={directYouTubeEmbed ?? buildPrivacyEnhancedEmbedUrl(relatedFairUseClip!)}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  referrerPolicy="strict-origin-when-cross-origin"
                />
              </div>
              {relatedFairUseClip && (
                <p className="gn-media-caption">
                  Related timestamped clip: <strong>{relatedFairUseClip.outlet}</strong> ({relatedFairUseClip.showOrHost}) — {relatedFairUseClip.claimSummary}
                </p>
              )}
            </section>
          )}

          <section className="gn-linked-ballot" aria-label="Linked civic priority ballot">
            <div className="gn-section-head-row">
              <h2 className="gn-section-h2">Linked Priority Ballot</h2>
              {matchedTopic ? (
                <Link href={`/issue/${matchedTopic.id}`} className="pm-inline-cta">
                  Open full ballot page →
                </Link>
              ) : (
                <Link
                  href={`/propose?title=${encodeURIComponent(story.title)}${originalHref ? `&sourceUrl=${encodeURIComponent(originalHref)}` : ''}`}
                  className="pm-inline-cta"
                >
                  Propose ballot from this report →
                </Link>
              )}
            </div>

            {voteError && <p role="alert" className="vote-error">{voteError}</p>}

            {linkedBallot ? (
              <BallotCard
                ballot={linkedBallot}
                userVote={userVotes[linkedBallot.id] ?? null}
                onVote={vote}
              />
            ) : matchedTopic ? (
              <div className="panel panel-pad">
                <h3 style={{ margin: '0 0 8px', fontSize: '1.02rem' }}>{matchedTopic.title}</h3>
                <p style={{ margin: '0 0 12px', fontSize: '.88rem', color: 'var(--ink-soft)' }}>
                  {matchedTopic.description}
                </p>
                <Link href={`/issue/${matchedTopic.id}`} className="btn btn-primary btn-sm">
                  Vote across Global, In-Country &amp; Diaspora cohorts →
                </Link>
              </div>
            ) : (
              <p style={{ margin: 0, fontSize: '.88rem', color: 'var(--muted)' }}>
                No seeded regional ballot is paired with this story yet. Citizens can raise an issue above.
              </p>
            )}
          </section>

          <Comments storyId={story.id} />
        </main>

        <GroundCoverageRail
          coverage={story}
          primarySourceId={story.sourceId}
          primarySourceName={story.sourceName}
          updatedAt={story.updatedAt}
        />
      </div>

      <SignInModal open={signInOpen} onClose={closeSignIn} />
    </div>
  );
}
