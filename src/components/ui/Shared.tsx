'use client';

import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { SCALES, Issue, photoUrl } from '@/lib/data';
import { Icon, BrandMark, Flag, CAT_COLOR } from './icons';
import Link from 'next/link';
import { DataStatusBadge } from './DataStatusBadge';
import { createBrowserSupabaseClient } from '@/lib/supabaseAuth/browser';
import { resolveTopicImage } from '@/lib/topicMedia';

export function fmt(n: number) {
  if (n >= 1000000) return (n / 1000000).toFixed(1).replace(/\.0$/, '') + 'M';
  if (n >= 1000) return (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k';
  return String(n);
}

export function scaleMeta(key: string) { 
  return SCALES.find(s => s.key === key) || { key: '', label: '', ico: '' }; 
}

export function isResolvableMediaId(id: string): boolean {
  if (!id) return false;
  if (id.startsWith('//')) return false;
  return id.startsWith('photo-') || id.startsWith('https://') || id.startsWith('/');
}

export function Media({ id, cat, ratio = '16 / 9', children }: { id: string, cat: string, ratio?: string, children?: React.ReactNode }) {
  const [ok, setOk] = useState(true);
  const color = CAT_COLOR[cat] || 'var(--primary-deep)';
  const isDirectUrl = id.startsWith('https://') || (id.startsWith('/') && !id.startsWith('//'));
  const imgSrc = isDirectUrl ? id : photoUrl(id, 700);
  return (
    <div className="media" style={{ '--cat': color, aspectRatio: ratio } as React.CSSProperties}>
      <div className="media-bg" />
      <div className="media-watermark"><Icon name={cat} size={64} stroke={1.3} /></div>
      {isResolvableMediaId(id) && ok && (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="media-img" src={imgSrc} alt="" loading="lazy"
          referrerPolicy="no-referrer" onError={() => setOk(false)} onLoad={() => setOk(true)} />
      )}
      <div className="media-shade" />
      {children}
    </div>
  );
}

export function Sparkline({ data, w = 64, h = 24, color }: { data: number[], w?: number, h?: number, color?: string }) {
  const min = Math.min(...data), max = Math.max(...data);
  const span = Math.max(1, max - min);
  const pts = data.map((v, i) => [(i / (data.length - 1)) * w, h - ((v - min) / span) * (h - 4) - 2]);
  const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
  const up = data[data.length - 1] >= data[0];
  const c = color || (up ? 'var(--for)' : 'var(--against)');
  const gid = 'sg' + Math.round(pts[0][1] * 1000) + data.length;
  return (
    <svg width={w} height={h} style={{ display: 'block', overflow: 'visible' }}>
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={c} stopOpacity="0.22" />
          <stop offset="100%" stopColor={c} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={d + ` L${w} ${h} L0 ${h} Z`} fill={`url(#${gid})`} />
      <path d={d} fill="none" stroke={c} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r="2.4" fill={c} />
    </svg>
  );
}

export function SentimentBar({ issue, showLegend = true }: { issue: Issue, showLegend?: boolean }) {
  return (
    <div>
      <div className="sbar">
        <i className="s-for" style={{ width: issue.for + '%' }} />
        <i className="s-against" style={{ width: issue.against + '%' }} />
        <i className="s-unsure" style={{ width: issue.unsure + '%' }} />
      </div>
      {showLegend && (
        <div className="sbar-legend">
          <span style={{ color: 'var(--for)' }}>{issue.for}% For</span>
          <span style={{ color: 'var(--against)' }}>{issue.against}% Against</span>
          <span>{issue.unsure}% Unsure</span>
        </div>
      )}
    </div>
  );
}

export function TrendChart({ data, height = 220 }: { data: number[], height?: number }) {
  const w = 720, h = height, padL = 6, padR = 6, padT = 16, padB = 22;
  const innerW = w - padL - padR, innerH = h - padT - padB;
  const pts = data.map((v, i) => [padL + (i / (data.length - 1)) * innerW, padT + (1 - v / 100) * innerH]);
  function smooth(p: number[][]) {
    let d = `M ${p[0][0]} ${p[0][1]}`;
    for (let i = 1; i < p.length; i++) {
      const x0 = p[i - 1][0], y0 = p[i - 1][1], x1 = p[i][0], y1 = p[i][1], cx = (x0 + x1) / 2;
      d += ` C ${cx} ${y0}, ${cx} ${y1}, ${x1} ${y1}`;
    }
    return d;
  }
  const line = smooth(pts);
  const area = line + ` L ${pts[pts.length - 1][0]} ${padT + innerH} L ${pts[0][0]} ${padT + innerH} Z`;
  return (
    <div className="chart-wrap">
      <svg viewBox={`0 0 ${w} ${h}`} width="100%" height={h} preserveAspectRatio="none" style={{ overflow: 'visible' }}>
        <defs>
          <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--for)" stopOpacity="0.20" />
            <stop offset="100%" stopColor="var(--for)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0, 25, 50, 75, 100].map(g => {
          const y = padT + (1 - g / 100) * innerH;
          return (
            <g key={g}>
              <line x1={padL} y1={y} x2={w - padR} y2={y} stroke="var(--hairline)" strokeWidth="1" />
              <text x={w - padR} y={y - 4} textAnchor="end" fontSize="10" fontFamily="JetBrains Mono, monospace" fill="var(--faint)">{g}%</text>
            </g>
          );
        })}
        <path d={area} fill="url(#trendFill)" />
        <path d={line} fill="none" stroke="var(--for)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r="4.5" fill="var(--for)" stroke="var(--surface)" strokeWidth="2" />
      </svg>
    </div>
  );
}

export function QuickVote({ issue, vote, onVote }: { issue: Issue, vote: string | null, onVote: (id: string, vote: string) => void }) {
  return (
    <div className="qv" onClick={(e) => e.stopPropagation()}>
      <button className={'qv-btn qv-for' + (vote === 'for' ? ' sel' : '')} onClick={() => onVote(issue.id, 'for')}>
        <Icon name="up" size={15} stroke={2.2} /> For <span className="qv-pct">{issue.for}%</span>
      </button>
      <button className={'qv-btn qv-against' + (vote === 'against' ? ' sel' : '')} onClick={() => onVote(issue.id, 'against')}>
        <Icon name="down" size={15} stroke={2.2} /> Against <span className="qv-pct">{issue.against}%</span>
      </button>
    </div>
  );
}

export function IssueCard({ issue, vote, onVote, onOpen }: { issue: Issue, vote: string | null, onVote: (id: string, vote: string) => void, onOpen: (id: string) => void }) {
  const sm = scaleMeta(issue.scale);
  return (
    <article className="icard" onClick={() => onOpen(issue.id)}>
      <Media id={issue.img} cat={issue.category}>
        <div className="media-chips">
          <span className="mchip"><Icon name={sm.ico} size={13} stroke={2} />{sm.label}</span>
          <span className="mchip"><Icon name={issue.category} size={13} stroke={2} />{issue.category}</span>
          {issue.isSample && <span className="mchip"><DataStatusBadge status="sample" /></span>}
        </div>
        <div className="media-region">
          <Flag cc={issue.cc || undefined} size={18} />{issue.region}
        </div>
      </Media>

      <div className="icard-body">
        <h3 className="icard-q">{issue.question}</h3>

        <div className="icard-pct">
          <span className="big">{issue.for}<span className="pct-sym">%</span></span>
          <span className="lbl">lean&nbsp;For</span>
          <span className="icard-spark"><Sparkline data={issue.history} /></span>
        </div>

        <SentimentBar issue={issue} />
        <QuickVote issue={issue} vote={vote} onVote={onVote} />

        <div className="icard-foot">
          <span className="icard-voices"><Icon name="users" size={14} stroke={1.9} /><b>{fmt(issue.voices)}</b> {issue.isSample ? 'sample voices' : 'voices'}</span>
          {!issue.isSample && <span className="deadline"><Icon name="clock" size={13} stroke={1.9} />{issue.deadline}</span>}
        </div>
      </div>
    </article>
  );
}

import type { IssueAnalysis } from '@/lib/civic/issueAnalysis';

export interface BallotOption {
  id: string;
  option_key: string;
  option_text: string;
  vote_count: number;
  cohort_counts?: Record<string, number>;
}

export interface Ballot {
  id: string;
  title: string;
  description: string | null;
  category: string;
  options: BallotOption[];
  cohort_totals: Record<string, number>;
  created_at: string;
  closes_at: string | null;
  ai_analysis?: IssueAnalysis | null;
}

export function VoteSplitRing({ pct }: { pct: number }) {
  const clamped = Math.max(0, Math.min(100, pct));
  const r = 20;
  const circ = 2 * Math.PI * r;
  const dash = (clamped / 100) * circ;
  return (
    <div className="pm-ring-wrap icard-pct" title={`${clamped}% leading option share`}>
      <svg width="52" height="52" viewBox="0 0 52 52" aria-hidden="true" className="pm-ring-svg">
        <circle cx="26" cy="26" r={r} fill="none" stroke="var(--bg-deep)" strokeWidth="4.5" />
        <circle
          cx="26"
          cy="26"
          r={r}
          fill="none"
          stroke="var(--for)"
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeDasharray={`${dash.toFixed(1)} ${circ.toFixed(1)}`}
          transform="rotate(-90 26 26)"
        />
      </svg>
      <div className="pm-ring-text">
        <span className="big">{clamped}<span className="pct-sym">%</span></span>
        <span className="lbl">lead</span>
      </div>
    </div>
  );
}

export function BallotCard({
  ballot,
  userVote,
  onVote,
  bookmarked = false,
  onToggleBookmark,
  deferred = false,
}: {
  ballot: Ballot;
  userVote: { optionId: string; cohort: string } | null;
  onVote: (ballotId: string, optionId: string, cohort: string) => void;
  bookmarked?: boolean;
  onToggleBookmark?: (ballotId: string) => void;
  deferred?: boolean;
}) {
  const router = useRouter();
  const totalVotes = ballot.options.reduce((sum, o) => sum + o.vote_count, 0);
  const [selectedCohort, setSelectedCohort] = React.useState<'global' | 'in_country' | 'displaced_diaspora'>('global');

  const cohortTotal = ballot.cohort_totals[selectedCohort] || 0;
  const leadingPct =
    totalVotes > 0
      ? Math.round((Math.max(...ballot.options.map((o) => o.vote_count)) / totalVotes) * 100)
      : 0;

  const topicImage = resolveTopicImage(ballot);
  const regionMatch = ballot.title.match(/^([A-Za-z ]{2,14}):\s+/);
  const regionBadge = regionMatch ? regionMatch[1].trim() : 'Global';

  const handleTransitionOpen = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    const doc = document as Document & { startViewTransition?: (cb: () => void) => void };
    if (typeof doc.startViewTransition === 'function' && !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      e.preventDefault();
      doc.startViewTransition(() => {
        router.push(`/issue/${ballot.id}`);
      });
    }
  };

  return (
    <article className={`icard pm-market-card${deferred ? ' pm-card-deferred' : ''}`} style={{ cursor: 'default' }}>
      <div className="pm-card-media-strip">
        <Media id={topicImage} cat={ballot.category} ratio="16 / 9">
          <div className="media-chips">
            <span className="mchip">{regionBadge}</span>
            <span className="mchip"><Icon name={ballot.category} size={12} stroke={2} />{ballot.category}</span>
          </div>
          {onToggleBookmark && (
            <button
              type="button"
              className={`pm-bookmark-btn${bookmarked ? ' active' : ''}`}
              aria-pressed={bookmarked}
              aria-label={bookmarked ? 'Remove saved topic' : 'Save topic'}
              onClick={() => onToggleBookmark(ballot.id)}
            >
              {bookmarked ? '★' : '☆'}
            </button>
          )}
        </Media>
      </div>

      <div className="icard-body pm-card-body">
        <div className="pm-card-head">
          <h3 className="icard-q">
            <Link href={`/issue/${ballot.id}`} className="icard-link" onClick={handleTransitionOpen}>
              {ballot.title}
            </Link>
          </h3>
          <VoteSplitRing pct={leadingPct} />
        </div>

        <div className="ballot-options pm-ballot-options">
          {ballot.options.map((option) => {
            const count = option.cohort_counts?.[selectedCohort] ?? 0;
            const share = cohortTotal > 0 ? Math.round((count / cohortTotal) * 100) : 0;
            const selected = userVote?.optionId === option.id;
            return (
              <button
                key={option.id}
                type="button"
                aria-pressed={selected}
                className={`ballot-opt ${selected ? 'selected' : ''}`}
                onClick={() => onVote(ballot.id, option.id, selectedCohort)}
              >
                <span className="opt-fill" style={{ width: share + '%' }} aria-hidden="true" />
                <span className="opt-text">{option.option_text}</span>
                <span className="opt-count">{share}% · {fmt(count)}</span>
              </button>
            );
          })}
        </div>

        <div className="cohort-selector pm-cohort-row">
          <label>
            <Icon name="users" size={13} stroke={1.9} />
            <span className="sr-only">Perspective</span>
            <select
              aria-label="Perspective"
              value={selectedCohort}
              onChange={(e) => setSelectedCohort(e.target.value as 'global' | 'in_country' | 'displaced_diaspora')}
            >
              <option value="global">Global ({cohortTotal})</option>
              <option value="in_country">In-Country</option>
              <option value="displaced_diaspora">Diaspora</option>
            </select>
          </label>
          <span className="icard-voices"><b className="mono">{fmt(totalVotes)}</b> voices</span>
          <Link href={`/issue/${ballot.id}`} className="icard-link pm-details-link" onClick={handleTransitionOpen}>
            Details →
          </Link>
        </div>
      </div>
    </article>
  );
}

const PRIMARY_TOPBAR_LINKS = [
  { href: '/news', label: 'News' },
  { href: '/bills', label: 'Bills' },
  { href: '/debates', label: 'Debates' },
  { href: '/verify', label: 'Verify' },
  { href: '/propose', label: 'Propose' },
] as const;

const MORE_TOPBAR_LINKS = [
  { href: '/topics', label: '8-Country Topics' },
  { href: '/legislature', label: 'Legislature' },
  { href: '/coverage', label: 'Coverage' },
  { href: '/minds', label: '2,000 Minds' },
  { href: '/governance', label: '1P1V Governance' },
  { href: '/enrol', label: 'Enrol HumanPass' },
  { href: '/learn', label: 'Learn' },
  { href: '/how-it-works', label: 'How UtP Works' },
  { href: '/get-involved', label: 'Get involved' },
] as const;

const DESKTOP_NAV_LINKS = [
  { href: '/bills', label: 'Bills', icon: 'doc', section: 'Explore' },
  { href: '/legislature', label: 'Legislature', icon: 'gov', section: 'Explore' },
  { href: '/coverage', label: 'Coverage', icon: 'regional', section: 'Explore' },
  { href: '/news', label: 'News', icon: 'news', section: 'Explore' },
  { href: '/minds', label: '2,000 Minds', icon: 'spark', section: 'Explore' },
  { href: '/debates', label: 'Debates', icon: 'debate', section: 'Civic Tools' },
  { href: '/learn', label: 'Learn', icon: 'book', section: 'Civic Tools' },
  { href: '/verify', label: 'Verify', icon: 'shield', section: 'Civic Tools' },
  { href: '/propose', label: 'Propose', icon: 'bolt', section: 'Civic Tools' },
  { href: '/governance', label: 'Governance', icon: 'gov', section: 'Civic Tools' },
  { href: '/enrol', label: 'Enrol Pass', icon: 'users', section: 'Civic Tools' },
  { href: '/get-involved', label: 'Get involved', icon: 'spark', section: 'Civic Tools' },
] as const;

export function TopBar({ query, onQuery, onHome }: { query?: string, onQuery?: (q: string) => void, onHome?: () => void }) {
  const router = useRouter();
  const [authenticated, setAuthenticated] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const menuToggleRef = useRef<HTMLButtonElement | null>(null);
  const drawerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    let active = true;
    const supabase = createBrowserSupabaseClient();
    if (!supabase?.auth) return;

    Promise.resolve(supabase.auth.getSession?.())
      .then((res) => {
        if (active) setAuthenticated(Boolean(res?.data?.session));
      })
      .catch(() => {
        if (active) setAuthenticated(false);
      });

    const listener = supabase.auth.onAuthStateChange?.((_event, session) => {
      if (active) setAuthenticated(Boolean(session));
    });

    return () => {
      active = false;
      listener?.data?.subscription?.unsubscribe?.();
    };
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const getFocusable = () => {
      const container = drawerRef.current;
      if (!container) return [] as HTMLElement[];
      return Array.from(
        container.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      );
    };

    const focusables = getFocusable();
    focusables[0]?.focus();

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
        return;
      }
      if (e.key === 'Tab') {
        const items = getFocusable();
        if (items.length === 0) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    const toggleEl = menuToggleRef.current;
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = prevOverflow;
      toggleEl?.focus();
    };
  }, [mobileMenuOpen]);

  const handleSignIn = () => {
    setMobileMenuOpen(false);
    router.push('/login');
  };

  const handleSignOut = async () => {
    setMobileMenuOpen(false);
    const supabase = createBrowserSupabaseClient();
    try {
      await supabase?.auth?.signOut?.();
    } finally {
      setAuthenticated(false);
      router.refresh?.();
    }
  };
  
  const handleHome = () => {
    setMobileMenuOpen(false);
    if (onHome) {
      onHome();
    } else {
      router.push('/');
    }
  };

  const mobileDrawer =
    mobileMenuOpen && mounted
      ? createPortal(
          <div
            className="mobile-drawer-backdrop"
            role="presentation"
            onClick={() => setMobileMenuOpen(false)}
          >
            <div
              id="utp-mobile-drawer"
              ref={drawerRef}
              className="mobile-drawer"
              role="dialog"
              aria-modal="true"
              aria-label="Site navigation menu"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mobile-drawer-head">
                <button type="button" className="brand" onClick={handleHome} aria-label="Uniting the People home">
                  <BrandMark size={30} />
                  <div className="brand-name">
                    <b>Uniting the People</b>
                    <span>Civic Menu</span>
                  </div>
                </button>
                <button
                  type="button"
                  className="mobile-menu-toggle"
                  aria-label="Close navigation menu"
                  onClick={() => setMobileMenuOpen(false)}
                >
                  <Icon name="close" size={20} stroke={2} />
                </button>
              </div>

              {(['Explore', 'Civic Tools'] as const).map((section) => (
                <div key={section} className="mobile-drawer-section">
                  <span className="mobile-drawer-label">{section}</span>
                  <div className="mobile-drawer-list">
                    {DESKTOP_NAV_LINKS.filter((l) => l.section === section).map((item) => (
                      <Link
                        key={item.href}
                        href={item.href}
                        className="mobile-drawer-link"
                        onClick={() => setMobileMenuOpen(false)}
                      >
                        <Icon name={item.icon} size={18} stroke={1.9} />
                        <span>{item.label}</span>
                      </Link>
                    ))}
                  </div>
                </div>
              ))}

              <div className="mobile-drawer-foot">
                {authenticated ? (
                  <>
                    <Link
                      href="/account"
                      className="btn btn-ghost btn-block"
                      onClick={() => setMobileMenuOpen(false)}
                    >
                      Account &amp; Receipts
                    </Link>
                    <button
                      type="button"
                      className="btn btn-block"
                      style={{ background: 'var(--for)', color: 'white', border: 'none' }}
                      onClick={handleSignOut}
                    >
                      Sign Out
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className="btn btn-block"
                    style={{ background: 'var(--accent)', color: 'white', border: 'none' }}
                    onClick={handleSignIn}
                  >
                    Sign In to Vote
                  </button>
                )}
              </div>
            </div>
          </div>,
          document.body,
        )
      : null;

  const [navSearch, setNavSearch] = useState('');

  const handleNavSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = navSearch.trim();
    router.push(trimmed ? `/?q=${encodeURIComponent(trimmed)}` : '/');
  };

  return (
    <>
      <div className="scroll-progress" aria-hidden="true" />
      <header className="topbar">
        <div className="topbar-inner">
          <button type="button" className="brand" onClick={handleHome} aria-label="Uniting the People home">
            <BrandMark size={34} />
            <div className="brand-name">
              <b>Uniting the People</b>
              <span>Make your voice heard</span>
            </div>
          </button>

          <nav className="topbar-actions" aria-label="Primary navigation">
            {PRIMARY_TOPBAR_LINKS.map((item) => (
              <Link key={item.href} href={item.href} className="btn btn-quiet btn-sm" style={{ textDecoration: 'none', color: 'inherit' }}>
                {item.label}
              </Link>
            ))}
            <details className="topbar-more">
              <summary className="btn btn-quiet btn-sm">More ▾</summary>
              <div className="topbar-more-menu">
                {MORE_TOPBAR_LINKS.map((item) => (
                  <Link key={item.href} href={item.href} className="topbar-more-link">
                    {item.label}
                  </Link>
                ))}
              </div>
            </details>
            {authenticated && <Link href="/account" className="btn btn-quiet btn-sm" style={{ textDecoration: 'none', color: 'inherit' }}>Account</Link>}
          </nav>

          {onQuery ? (
            <div className="searchbox topbar-search-center">
              <Icon name="search" size={15} stroke={2} />
              <input
                value={query || ''}
                onChange={(e) => onQuery(e.target.value)}
                placeholder="Search topics, regions, legislation…"
                aria-label="Search topics, regions, legislation"
              />
              <kbd className="search-kbd mono" aria-hidden="true">/</kbd>
            </div>
          ) : (
            <form className="searchbox topbar-search-center" onSubmit={handleNavSearchSubmit} role="search">
              <Icon name="search" size={15} stroke={2} />
              <input
                value={navSearch}
                onChange={(e) => setNavSearch(e.target.value)}
                placeholder="Search topics, regions, legislation…"
                aria-label="Search site topics"
              />
            </form>
          )}

          <div className="topbar-right-controls">
            <Link href="/governance" className="btn btn-primary btn-sm topbar-cta-pill">
              Governance ↗
            </Link>
            {authenticated ? (
              <button type="button" className="btn btn-sm topbar-auth-btn" style={{ background: 'var(--for)', color: 'white', border: 'none' }} onClick={handleSignOut}>Sign Out</button>
            ) : (
              <button type="button" className="btn btn-sm topbar-auth-btn" style={{ background: 'var(--accent)', color: 'white', border: 'none' }} onClick={handleSignIn}>Sign In</button>
            )}
            <button
              ref={menuToggleRef}
              type="button"
              className="mobile-menu-toggle"
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              aria-controls="utp-mobile-drawer"
              onClick={() => setMobileMenuOpen((v) => !v)}
            >
              <Icon name={mobileMenuOpen ? 'close' : 'menu'} size={22} stroke={2} />
            </button>
          </div>
        </div>
      </header>
      {mobileDrawer}
    </>
  );
}
