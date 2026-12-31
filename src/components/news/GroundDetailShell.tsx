'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { NEWS_SOURCES, type FundingModel } from '@/lib/news/sources';
import { safeHref } from '@/lib/news/syndication';
import type { CoverageExcerpt, CoverageOutlet, LensGroup, StoryCoverage } from '@/lib/stories/types';
import { Icon } from '@/components/ui/icons';

const FUNDING_LABELS: Record<FundingModel, string> = {
  nonprofit_independent: '501(c)(3) / Nonprofit',
  subscriber_independent: 'Subscriber-Funded',
  creator_independent: 'Creator-Independent',
  independent_media: 'Independent Media',
  public_state_funded: 'Public / State-Funded',
};

const TRENDING_TAGS = [
  { label: '#AI-Grid', href: '/news?topic=usa-grid-datacenter-tariffs' },
  { label: '#Ukraine-Security', href: '/news?topic=ukraine-security-guarantees-war-termination' },
  { label: '#Taiwan-Strait', href: '/news?topic=china-taiwan-strait-maritime-stability' },
  { label: '#Middle-East-IAEA', href: '/news?topic=iran-nuclear-iaea-verification-sanctions' },
  { label: '#Federal-Debt', href: '/news?topic=usa-fiscal-debt-procurement-audits' },
  { label: '#India-DPI', href: '/news?topic=india-digital-public-infrastructure-privacy' },
] as const;

export function triggerFeedbackWidget(category = 'bug', prefill = '') {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent('utp:open-feedback', {
      detail: { category, prefill },
    }),
  );
}

export function GroundLeftRail() {
  const router = useRouter();
  const [search, setSearch] = useState('');

  const onSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = search.trim();
    router.push(q ? `/news?q=${encodeURIComponent(q)}` : '/news');
  };

  return (
    <aside className="gn-left-rail" aria-label="Story and issue navigation">
      <form className="gn-rail-search" onSubmit={onSearchSubmit}>
        <Icon name="search" size={14} stroke={2} />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search news & ballots"
          aria-label="Search news and ballots"
        />
      </form>

      <div className="gn-rail-ctas">
        <Link href="/propose" className="gn-pill-solid">
          Participate
        </Link>
        <Link href="/login" className="gn-pill-outline">
          Log In
        </Link>
      </div>

      <nav className="gn-rail-nav" aria-label="Editorial views">
        <Link href="/news" className="gn-rail-link">
          <Icon name="book" size={15} stroke={1.9} />
          <span>Briefing</span>
        </Link>
        <Link href="/news?view=blindspot" className="gn-rail-link">
          <Icon name="shield" size={15} stroke={1.9} />
          <span>Blindspot</span>
        </Link>
        <Link href="/coverage" className="gn-rail-link">
          <Icon name="local" size={15} stroke={1.9} />
          <span>Local</span>
        </Link>
        <Link href="/" className="gn-rail-link">
          <Icon name="poll" size={15} stroke={1.9} />
          <span>Priority Ballots</span>
        </Link>
      </nav>

      <div className="gn-rail-section">
        <span className="gn-rail-heading">Trending Topics</span>
        <div className="gn-rail-tags">
          {TRENDING_TAGS.map((tag) => (
            <Link key={tag.href} href={tag.href} className="gn-tag-link">
              {tag.label}
            </Link>
          ))}
        </div>
      </div>

      <div className="gn-rail-foot">
        <button
          type="button"
          className="gn-feedback-link"
          onClick={() => triggerFeedbackWidget('idea', '')}
        >
          <Icon name="debate" size={15} stroke={1.9} />
          <span>Share Feedback</span>
        </button>
      </div>
    </aside>
  );
}

const LENS_META: ReadonlyArray<{ key: LensGroup; label: string; short: string; colorClass: string }> = [
  { key: 'left', label: 'Left', short: 'L', colorClass: 'gn-seg-left' },
  { key: 'center', label: 'Center', short: 'C', colorClass: 'gn-seg-center' },
  { key: 'right', label: 'Right', short: 'R', colorClass: 'gn-seg-right' },
  { key: 'independent', label: 'Independent / Global', short: 'Ind', colorClass: 'gn-seg-ind' },
];

export function GroundLensExcerpts({
  coverage,
  contextTitle,
  provenanceNote = 'Direct excerpts from cited outlets',
}: {
  coverage: StoryCoverage;
  contextTitle: string;
  provenanceNote?: string;
}) {
  const populatedGroups = useMemo(
    () => LENS_META.filter((g) => (coverage.rawExcerptsByLens[g.key]?.length ?? 0) > 0),
    [coverage],
  );

  const defaultLens: LensGroup = populatedGroups[0]?.key ?? 'center';
  const [activeLens, setActiveLens] = useState<LensGroup>(defaultLens);
  const [compareSides, setCompareSides] = useState(false);

  const effectiveLens =
    (coverage.rawExcerptsByLens[activeLens]?.length ?? 0) > 0 ? activeLens : defaultLens;

  const visibleTabs = useMemo(
    () => LENS_META.filter((g) => g.key !== 'independent' || coverage.countsByLens.independent > 0),
    [coverage.countsByLens.independent],
  );

  const renderExcerptList = (items: readonly CoverageExcerpt[]) => (
    <ul className="gn-excerpt-bullets">
      {items.map((item, idx) => {
        const href = safeHref(item.url);
        return (
          <li key={`${item.outlet}-${idx}`}>
            <span>{item.excerpt}</span>{' '}
            {href ? (
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="gn-cite-outlet"
              >
                {item.outlet} ↗
              </a>
            ) : (
              <strong className="gn-cite-outlet">{item.outlet}</strong>
            )}
          </li>
        );
      })}
    </ul>
  );

  return (
    <section className="gn-lens-panel" aria-label="Perspective excerpts">
      <div className="gn-lens-toolbar">
        <div className="gn-segmented" role="tablist" aria-label="Editorial lens tabs">
          {visibleTabs.map((tab) => {
            const count = coverage.countsByLens[tab.key] ?? 0;
            const selected = !compareSides && effectiveLens === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={selected}
                disabled={count === 0}
                className={`gn-seg-btn${selected ? ' active' : ''}`}
                onClick={() => {
                  setCompareSides(false);
                  setActiveLens(tab.key);
                }}
              >
                {tab.label} <span className="mono">({count})</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          className={`gn-compare-btn${compareSides ? ' active' : ''}`}
          aria-pressed={compareSides}
          onClick={() => setCompareSides((v) => !v)}
        >
          <Icon name="layers" size={14} stroke={2} />
          <span>Compare Sides</span>
        </button>
      </div>

      {coverage.totalSources === 0 ? (
        <p className="gn-single-note" role="status">
          No multi-outlet wire excerpts matched this topic yet. Review primary filings and discussion below.
        </p>
      ) : compareSides ? (
        populatedGroups.length >= 2 ? (
          <div className="gn-compare-grid">
            {populatedGroups.map((grp) => (
              <div key={grp.key} className="gn-compare-col">
                <h3 className="gn-compare-heading">
                  {grp.label} ({coverage.countsByLens[grp.key]})
                </h3>
                {renderExcerptList(coverage.rawExcerptsByLens[grp.key])}
              </div>
            ))}
          </div>
        ) : (
          <div className="gn-single-compare-box" role="status">
            <p className="gn-single-note">
              Only 1 perspective ({populatedGroups[0]?.label ?? 'Independent'}) has reported on this event so far — side-by-side comparison appears when a second lens publishes.
            </p>
            {populatedGroups[0] && renderExcerptList(coverage.rawExcerptsByLens[populatedGroups[0].key])}
          </div>
        )
      ) : (
        renderExcerptList(coverage.rawExcerptsByLens[effectiveLens] ?? [])
      )}

      <div className="gn-summary-foot">
        <span className="gn-provenance">{provenanceNote}</span>
        <button
          type="button"
          className="gn-wrong-link"
          onClick={() =>
            triggerFeedbackWidget('bug', `Summary or excerpt check on: ${contextTitle}`)
          }
        >
          Does this summary seem wrong?
        </button>
      </div>
    </section>
  );
}

function monogram(name: string): string {
  const words = name.replace(/[^A-Za-z0-9 ]/g, '').trim().split(/\s+/);
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  return name.slice(0, 2).toUpperCase();
}

function calcSharePct(count: number, total: number): number {
  return total > 0 ? Math.round((count / total) * 100) : 0;
}

export function GroundCoverageRail({
  coverage,
  primarySourceId,
  primarySourceName,
  updatedAt,
  children,
}: {
  coverage: StoryCoverage;
  primarySourceId?: string;
  primarySourceName?: string;
  updatedAt?: string;
  children?: React.ReactNode;
}) {
  const sourceRegistryEntry = useMemo(
    () => (primarySourceId ? NEWS_SOURCES.find((s) => s.id === primarySourceId) : undefined),
    [primarySourceId],
  );

  const total = coverage.totalSources;
  const lPct = calcSharePct(coverage.countsByLens.left, total);
  const cPct = calcSharePct(coverage.countsByLens.center, total);
  const rPct = calcSharePct(coverage.countsByLens.right, total);
  const iPct = calcSharePct(coverage.countsByLens.independent, total);

  const dominantGroup = useMemo(() => {
    if (total === 0) return 'No linked outlets';
    const ranked = [...LENS_META].sort(
      (a, b) => (coverage.countsByLens[b.key] ?? 0) - (coverage.countsByLens[a.key] ?? 0),
    );
    const top = ranked[0];
    return `${calcSharePct(coverage.countsByLens[top.key], total)} % ${top.label}`;
  }, [coverage.countsByLens, total]);

  const updatedLabel = useMemo(() => {
    if (!updatedAt || Number.isNaN(Date.parse(updatedAt))) return 'Recently';
    const mins = Math.max(1, Math.round((Date.now() - Date.parse(updatedAt)) / 60_000));
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.round(mins / 60);
    if (hrs < 48) return `${hrs}h ago`;
    return new Date(updatedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  }, [updatedAt]);

  const charterHref = sourceRegistryEntry ? safeHref(sourceRegistryEntry.siteUrl) : null;

  const badgeColumns = useMemo(
    () => LENS_META.filter((g) => g.key !== 'independent' || coverage.countsByLens.independent > 0),
    [coverage.countsByLens.independent],
  );

  return (
    <aside className="gn-right-rail" aria-label="Coverage details and bias distribution">
      <div className="gn-card">
        <h2 className="gn-card-title">Coverage Details</h2>

        {total <= 1 && (
          <div className="gn-single-banner" role="status">
            <strong>{total === 1 ? 'Single-source report (1 outlet)' : 'No wire outlets linked yet'}</strong>
            <p>
              {total === 1
                ? `Only ${primarySourceName ?? 'one outlet'} is matched to this event so far. Multi-outlet lens ratios appear automatically as additional desks report.`
                : 'Showing primary ballot record; independent wire matching updates as stories arrive.'}
            </p>
          </div>
        )}

        <dl className="gn-kv-list">
          <div className="gn-kv-row">
            <dt>Total News Sources</dt>
            <dd className="mono">{total}</dd>
          </div>
          <div className="gn-kv-row">
            <dt>Leaning Left</dt>
            <dd className="mono">{coverage.countsByLens.left}</dd>
          </div>
          <div className="gn-kv-row">
            <dt>Center</dt>
            <dd className="mono">{coverage.countsByLens.center}</dd>
          </div>
          <div className="gn-kv-row">
            <dt>Leaning Right</dt>
            <dd className="mono">{coverage.countsByLens.right}</dd>
          </div>
          {coverage.countsByLens.independent > 0 && (
            <div className="gn-kv-row">
              <dt>Independent / Global</dt>
              <dd className="mono">{coverage.countsByLens.independent}</dd>
            </div>
          )}
          <div className="gn-kv-row">
            <dt>Last Updated</dt>
            <dd>{updatedLabel}</dd>
          </div>
          <div className="gn-kv-row">
            <dt>Bias Distribution</dt>
            <dd>{dominantGroup}</dd>
          </div>
          <div className="gn-kv-row">
            <dt>Blindspot Check</dt>
            <dd>
              {coverage.isBlindspot
                ? '1-sided coverage alert'
                : total < 3
                  ? 'Needs 3+ sources'
                  : 'Balanced across sides'}
            </dd>
          </div>
          {sourceRegistryEntry && (
            <div className="gn-kv-row">
              <dt>Owner / Funding</dt>
              <dd>
                {charterHref ? (
                  <a href={charterHref} target="_blank" rel="noopener noreferrer" className="gn-charter-link">
                    {FUNDING_LABELS[sourceRegistryEntry.fundingModel]} ↗
                  </a>
                ) : (
                  FUNDING_LABELS[sourceRegistryEntry.fundingModel]
                )}
              </dd>
            </div>
          )}
        </dl>

        {sourceRegistryEntry?.charterSummary && (
          <p className="gn-charter-note">{sourceRegistryEntry.charterSummary}</p>
        )}
      </div>

      <div className="gn-card">
        <h2 className="gn-card-title">Bias Distribution</h2>
        <p className="gn-bias-sub">{dominantGroup}</p>

        <div className="gn-stack-bar" role="img" aria-label={`Bias distribution: Left ${lPct}%, Center ${cPct}%, Right ${rPct}%`}>
          {lPct > 0 && (
            <span className="gn-bar-seg gn-bar-left" style={{ width: `${lPct}%` }}>
              L {lPct}%
            </span>
          )}
          {cPct > 0 && (
            <span className="gn-bar-seg gn-bar-center" style={{ width: `${cPct}%` }}>
              C {cPct}%
            </span>
          )}
          {rPct > 0 && (
            <span className="gn-bar-seg gn-bar-right" style={{ width: `${rPct}%` }}>
              R {rPct}%
            </span>
          )}
          {iPct > 0 && (
            <span className="gn-bar-seg gn-bar-ind" style={{ width: `${iPct}%` }}>
              Ind {iPct}%
            </span>
          )}
          {total === 0 && <span className="gn-bar-seg gn-bar-center" style={{ width: '100%' }}>0 outlets</span>}
        </div>

        <div
          className="gn-outlet-cols"
          style={{ gridTemplateColumns: `repeat(${badgeColumns.length}, minmax(0, 1fr))` }}
        >
          {badgeColumns.map((col) => {
            const outlets: CoverageOutlet[] = coverage.outletsByLens[col.key] ?? [];
            const shown = outlets.slice(0, 5);
            const overflow = Math.max(0, outlets.length - shown.length);
            return (
              <div key={col.key} className="gn-outlet-col">
                <span className="gn-col-head mono">{col.short}</span>
                {shown.map((o) => {
                  const href = safeHref(o.url);
                  const pill = (
                    <span className="gn-outlet-badge" title={`${o.name} (${o.domain})`}>
                      {monogram(o.name)}
                    </span>
                  );
                  return href ? (
                    <a
                      key={`${o.domain}-${o.url}`}
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`${o.name} (${o.domain})`}
                    >
                      {pill}
                    </a>
                  ) : (
                    <span key={o.name}>{pill}</span>
                  );
                })}
                {overflow > 0 && <span className="gn-outlet-more mono">+{overflow}</span>}
              </div>
            );
          })}
        </div>
      </div>

      {children}
    </aside>
  );
}
