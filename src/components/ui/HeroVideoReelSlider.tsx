'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  HERO_VIDEO_REELS,
  HeroReelSpec,
  FairUseSourceClip,
  buildPrivacyEnhancedEmbedUrl,
} from '@/data/heroVideoReels';
import { fmt } from './Shared';
import { Icon } from './icons';

interface HeroVideoReelSliderProps {
  ballotCount: number;
  totalVoices: number;
}

class ReelErrorBoundary extends React.Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

function SourceClipsDrawer({
  reel,
  onClose,
}: {
  reel: HeroReelSpec;
  onClose: () => void;
}) {
  const [selectedClipIdx, setSelectedClipIdx] = useState(0);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const clip: FairUseSourceClip = reel.sourceClips[selectedClipIdx] ?? reel.sourceClips[0];

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeBtnRef.current?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (e.key === 'Tab') {
        const container = dialogRef.current;
        if (!container) return;
        const focusables = Array.from(
          container.querySelectorAll<HTMLElement>(
            'button:not([disabled]), a[href], iframe, [tabindex]:not([tabindex="-1"])',
          ),
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
      previouslyFocused?.focus?.();
    };
  }, [onClose]);

  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <div
        ref={dialogRef}
        className="reel-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="Fair-Use Timestamped Source Clips"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="reel-drawer-head">
          <div>
            <span className="reel-chip-meta">{reel.fairUseNotice}</span>
            <h3>{reel.headline}</h3>
          </div>
          <button ref={closeBtnRef} type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            Close
          </button>
        </div>

        <div className="reel-clip-tabs">
          {reel.sourceClips.map((item, idx) => (
            <button
              key={`${item.videoId}-${item.startSec}`}
              type="button"
              className={`catchip ${idx === selectedClipIdx ? 'active' : ''}`}
              onClick={() => setSelectedClipIdx(idx)}
            >
              {item.outlet} ({item.startSec}s–{item.endSec}s)
            </button>
          ))}
        </div>

        <div className="reel-embed-frame">
          <iframe
            title={`${clip.outlet} — ${clip.title}`}
            src={buildPrivacyEnhancedEmbedUrl(clip)}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
        </div>

        <div className="reel-clip-caption">
          <div>
            <b>{clip.outlet}</b> · <span>{clip.showOrHost}</span> ·{' '}
            <span className="mono">{clip.publishedDate}</span>
          </div>
          <p>{clip.claimSummary}</p>
        </div>
      </div>
    </div>
  );
}

const UTP_FEATURE_HIGHLIGHTS = [
  { label: 'How UtP Works', href: '/how-it-works', icon: 'book' },
  { label: 'Bias Comparison', href: '/news', icon: 'news' },
  { label: 'Verify Votes', href: '/verify', icon: 'shield' },
  { label: '2,000 Minds', href: '/minds', icon: 'spark' },
  { label: '1P1V Governance', href: '/governance', icon: 'gov' },
  { label: 'Enrol HumanPass', href: '/enrol', icon: 'users' },
] as const;

export function HeroVideoReelSlider({ ballotCount, totalVoices }: HeroVideoReelSliderProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [muted, setMuted] = useState(true);
  const [paused, setPaused] = useState(false);
  const [currentSec, setCurrentSec] = useState(0);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [videoError, setVideoError] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const activeReel = HERO_VIDEO_REELS[activeIndex] ?? HERO_VIDEO_REELS[0];

  useEffect(() => {
    setVideoError(false);
  }, [activeIndex]);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    el.muted = muted;
    setCurrentSec(0);
    if (paused || drawerOpen) {
      el.pause?.();
      return;
    }
    if (typeof navigator !== 'undefined' && !/jsdom/i.test(navigator.userAgent)) {
      const playPromise = el.play?.();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          // Browsers may defer autoplay under strict power-saving settings
        });
      }
    }
  }, [activeIndex, muted, paused, drawerOpen, videoError]);

  const activeCaption =
    activeReel.captions.find((c) => currentSec >= c.startSec && currentSec <= c.endSec) ??
    activeReel.captions[0];

  const prevIndex = (activeIndex - 1 + HERO_VIDEO_REELS.length) % HERO_VIDEO_REELS.length;
  const nextIndex = (activeIndex + 1) % HERO_VIDEO_REELS.length;
  const prevReel = HERO_VIDEO_REELS[prevIndex];
  const nextReel = HERO_VIDEO_REELS[nextIndex];

  const handlePrev = () => {
    setActiveIndex(prevIndex);
  };

  const handleNext = () => {
    setActiveIndex((prev) => (prev + 1) % HERO_VIDEO_REELS.length);
  };

  const handleTogglePlay = () => {
    const el = videoRef.current;
    if (!el) {
      setPaused((p) => !p);
      return;
    }
    if (paused) {
      setPaused(false);
      el.play?.()?.catch?.(() => {});
    } else {
      setPaused(true);
      el.pause?.();
    }
  };

  return (
    <section className="reel-hero" aria-label="Civic Briefing Video Reels">
      <div className="reel-hero-grid">
        <div className="reel-copy-col intro-elem">
          <span className="reel-eyebrow">
            <Icon name="spark" size={14} stroke={2} />
            {activeReel.eyebrow}
          </span>

          <h1 className="reel-headline">{activeReel.headline}</h1>
          <p className="reel-deck">{activeReel.deck}</p>

          <div className="reel-cta-row">
            <Link href={activeReel.topicHref} className="btn btn-primary">
              {activeReel.topicCtaLabel}
              <Icon name="arrowRight" size={15} stroke={2} />
            </Link>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setDrawerOpen(true)}
            >
              <Icon name="external" size={15} stroke={1.9} />
              Watch Source Clips ({activeReel.sourceClips.length})
            </button>
          </div>

          <div className="reel-feature-pills" aria-label="UtP platform features">
            {UTP_FEATURE_HIGHLIGHTS.map((feat) => (
              <Link key={feat.href} href={feat.href} className="reel-feature-pill">
                <Icon name={feat.icon} size={13} stroke={2} />
                <span>{feat.label}</span>
              </Link>
            ))}
          </div>

          <div className="reel-stats-strip intro-stats">
            <div className="reel-stat-cell">
              <b className="mono">{fmt(totalVoices)}</b>
              <span>Total ballot voices</span>
            </div>
            <div className="reel-stat-cell">
              <b className="mono">{ballotCount}</b>
              <span>Priority topics</span>
            </div>
            <div className="reel-stat-cell">
              <b className="mono">2,000</b>
              <span>Cited minds in /minds</span>
            </div>
          </div>
        </div>

        <div className="reel-stage-col">
          <ReelErrorBoundary
            fallback={
              <div className="reel-fallback">
                <p>Video briefing unavailable on this device. Open timestamped source clips below.</p>
              </div>
            }
          >
            <div className="reel-video-shell">
              {videoError ? (
                <div className="reel-fallback" role="status">
                  <p style={{ margin: '0 0 10px' }}>
                    Video briefing failed to load on this connection. Open the timestamped source clips below.
                  </p>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setDrawerOpen(true)}
                  >
                    Watch Source Clips ({activeReel.sourceClips.length})
                  </button>
                </div>
              ) : (
                <video
                  ref={videoRef}
                  key={activeReel.videoSrc}
                  className="reel-video-el"
                  src={activeReel.videoSrc}
                  poster={activeReel.posterSrc}
                  autoPlay={!paused && !drawerOpen}
                  muted={muted}
                  playsInline
                  preload="metadata"
                  onError={() => setVideoError(true)}
                  onTimeUpdate={(e) => setCurrentSec(e.currentTarget.currentTime)}
                  onEnded={() => {
                    if (!drawerOpen) handleNext();
                  }}
                />
              )}

              <div className="reel-stage-bar">
                <span className="reel-host-tag">
                  <b>{activeReel.hostName}</b> · {activeReel.hostRole}
                </span>

                <div className="reel-controls">
                  <button
                    type="button"
                    className="reel-ctrl-btn"
                    onClick={() => setMuted((m) => !m)}
                    aria-pressed={!muted}
                  >
                    {muted ? 'Unmute Commentary' : 'Mute Commentary'}
                  </button>
                  <button
                    type="button"
                    className="reel-ctrl-btn"
                    onClick={handleTogglePlay}
                  >
                    {paused ? 'Resume' : 'Pause'}
                  </button>
                  <button
                    type="button"
                    className="reel-ctrl-btn"
                    onClick={handleNext}
                  >
                    Skip / Next Reel →
                  </button>
                </div>
              </div>

              <div className="reel-live-caption" aria-live="polite">
                <span className="mono reel-caption-step">
                  REEL {activeReel.chapterNumber}/05
                </span>
                <span>{activeCaption.text}</span>
              </div>
            </div>
          </ReelErrorBoundary>

          <div className="reel-fairuse-foot">
            <span>{activeReel.fairUseNotice}</span>
            <Link href="/minds" className="reel-minds-link">
              1-Min Biography Shorts & 2,000-Mind Debates →
            </Link>
          </div>
        </div>
      </div>

      <div className="reel-pm-nav" aria-label="Featured reel navigation">
        <button
          type="button"
          className="reel-pm-step"
          onClick={handlePrev}
          aria-label={`Previous reel: ${prevReel.shortTab}`}
        >
          <span aria-hidden="true">‹</span> {prevReel.shortTab}
        </button>

        <div className="reel-pm-dots" aria-hidden="true">
          {HERO_VIDEO_REELS.map((reel, idx) => (
            <span
              key={reel.id}
              className={`reel-pm-dot${idx === activeIndex ? ' active' : ''}`}
            />
          ))}
        </div>

        <button
          type="button"
          className="reel-pm-step reel-pm-step-next"
          onClick={handleNext}
          aria-label={`Next reel: ${nextReel.shortTab}`}
        >
          {nextReel.shortTab} <span aria-hidden="true">›</span>
        </button>
      </div>

      <div className="reel-scrubber" role="tablist" aria-label="Civic video chapters">
        {HERO_VIDEO_REELS.map((reel, idx) => {
          const isSelected = idx === activeIndex;
          return (
            <button
              key={reel.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              className={`reel-tab ${isSelected ? 'active' : ''}`}
              onClick={() => setActiveIndex(idx)}
            >
              <span className="mono reel-tab-num">{reel.chapterNumber}</span>
              <span className="reel-tab-title">{reel.shortTab}</span>
            </button>
          );
        })}
      </div>

      {drawerOpen && (
        <SourceClipsDrawer reel={activeReel} onClose={() => setDrawerOpen(false)} />
      )}
    </section>
  );
}
