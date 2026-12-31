'use client';

import React, { useMemo, useState } from 'react';
import { TopBar } from '@/components/ui/Shared';
import { Icon } from '@/components/ui/icons';
import type {
  BiographyShortSpec,
  MindDomain,
  MindEra,
  MindProfile,
} from '@/lib/minds/catalog';
import type {
  DebateTopicPreset,
  SimulatedDebateResult,
} from '@/lib/minds/debateEngine';

interface MindsArenaClientProps {
  initialTopicId?: string;
  roster: readonly MindProfile[];
  domains: readonly MindDomain[];
  disclosure: string;
  shorts: readonly BiographyShortSpec[];
  topics: readonly DebateTopicPreset[];
  initialDebate: SimulatedDebateResult;
}

export function MindsArenaClient({
  initialTopicId,
  roster,
  domains,
  disclosure,
  shorts,
  topics,
  initialDebate,
}: MindsArenaClientProps) {
  const startPreset = topics.find((t) => t.id === initialTopicId) ?? topics[0];

  const [eraFilter, setEraFilter] = useState<MindEra | 'all'>('all');
  const [domainFilter, setDomainFilter] = useState<MindDomain | 'all'>('all');
  const [query, setQuery] = useState('');
  const [visibleCount, setVisibleCount] = useState(24);

  const [topicId, setTopicId] = useState(startPreset.id);
  const [customQuestion, setCustomQuestion] = useState('');
  const [selectedSlugs, setSelectedSlugs] = useState<string[]>([
    ...startPreset.suggestedSlugs,
  ]);
  const [debate, setDebate] = useState<SimulatedDebateResult>(initialDebate);
  const [simulating, setSimulating] = useState(false);
  const [debateNotice, setDebateNotice] = useState('');

  const bySlug = useMemo(() => new Map(roster.map((m) => [m.slug, m])), [roster]);

  const matchingMinds = useMemo(() => {
    const q = query.trim().toLowerCase();
    return roster.filter((m) => {
      if (eraFilter !== 'all' && m.era !== eraFilter) return false;
      if (domainFilter !== 'all' && m.domain !== domainFilter) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.contextLine.toLowerCase().includes(q) ||
        m.signatureFramework.toLowerCase().includes(q) ||
        m.publishedAnchor.toLowerCase().includes(q) ||
        m.domain.toLowerCase().includes(q)
      );
    });
  }, [roster, eraFilter, domainFilter, query]);

  const visibleMinds = useMemo(
    () => matchingMinds.slice(0, visibleCount),
    [matchingMinds, visibleCount],
  );

  const handleSelectPreset = (nextTopicId: string) => {
    setTopicId(nextTopicId);
    const preset = topics.find((t) => t.id === nextTopicId) ?? topics[0];
    setSelectedSlugs([...preset.suggestedSlugs]);
    setDebateNotice('Preset selected. Run "Generate Cited Exchange" to load the simulated turns.');
  };

  const toggleMindSelection = (slug: string) => {
    setSelectedSlugs((prev) => {
      if (prev.includes(slug)) {
        return prev.length > 2 ? prev.filter((s) => s !== slug) : prev;
      }
      if (prev.length >= 4) {
        return [...prev.slice(1), slug];
      }
      return [...prev, slug];
    });
  };

  const handleRunDebate = async () => {
    setSimulating(true);
    setDebateNotice('');
    try {
      const res = await fetch('/api/minds/debate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topicId,
          customQuestion: customQuestion.trim() || undefined,
          mindSlugs: selectedSlugs,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { debate?: SimulatedDebateResult };
        if (data.debate) {
          setDebate(data.debate);
          return;
        }
      }
      setDebateNotice('Debate simulator is temporarily unavailable. Please try again.');
    } catch {
      setDebateNotice('Debate simulator is temporarily unavailable. Please try again.');
    } finally {
      setSimulating(false);
    }
  };

  return (
    <div className="app">
      <TopBar query={query} onQuery={setQuery} />

      <main className="wrap">
        <section className="minds-hero">
          <div>
            <span className="minds-disclosure">
              <Icon name="shield" size={14} stroke={2} />
              {disclosure}
            </span>
            <h1 className="reel-headline">
              2,000 Historical & Contemporary Minds: Cited Debates & 1-Minute Biography Shorts
            </h1>
            <p className="reel-deck" style={{ marginTop: 10 }}>
              Pair 1,000 of history&apos;s most influential thinkers with 1,000 contemporary laureates
              and domain researchers across Physics, AI, Macroeconomics, Energy, Medicine, and
              Constitutional Law. Every exchange cites published works and never fabricates live
              personal endorsements.
            </p>
          </div>

          <div className="panel panel-pad">
            <h2 className="panel-title">Painterly 9:16 Shorts Pipeline</h2>
            <p className="panel-sub">
              60-second chiaroscuro animated explainers rendered deterministically for any mind in
              the Historical 1,000 catalog:
            </p>
            <code
              className="mono"
              style={{
                display: 'block',
                fontSize: '.76rem',
                padding: '10px 12px',
                borderRadius: 'var(--r-sm)',
                background: 'var(--surface-2)',
                border: '1px solid var(--border)',
                color: 'var(--ink)',
                overflowX: 'auto',
              }}
            >
              node scripts/video/render-biography-short.mjs --slug nikola-tesla
            </code>
          </div>
        </section>

        <div className="section-head">
          <h2>1-Minute Painterly Biography Shorts (9:16 · 60s)</h2>
          <span className="sub">Chiaroscuro storybook animation · mastered to -14 LUFS</span>
        </div>

        <section className="minds-shorts-grid" aria-label="1-Minute Animated Biography Shorts">
          {shorts.map((item) => (
            <article key={item.slug} className="short-card">
              <div className="short-video-wrap">
                <video
                  src={item.videoSrc}
                  poster={item.posterSrc}
                  controls
                  playsInline
                  preload="metadata"
                />
              </div>
              <div className="short-card-body">
                <span className="data-status">
                  {item.years} · {item.domain} · {item.durationSec}s
                </span>
                <h3 style={{ margin: 0, fontSize: '1.08rem' }}>{item.name}</h3>
                <p className="icard-desc" style={{ margin: 0 }}>
                  {item.hookLine}
                </p>
                <span className="mono" style={{ fontSize: '.73rem', color: 'var(--primary-deep)' }}>
                  Cited: {item.publishedAnchor}
                </span>
              </div>
            </article>
          ))}
        </section>

        <div className="section-head">
          <h2>Cited Multi-Mind Debate Simulator</h2>
          <span className="sub">Pick 2–4 minds below to correlate facts and primary frameworks</span>
        </div>

        <section className="minds-arena-layout">
          <div className="panel panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div>
              <label className="feedback-label" htmlFor="debate-topic-select">
                Policy / Scientific Question Preset
              </label>
              <select
                id="debate-topic-select"
                value={topicId}
                onChange={(e) => handleSelectPreset(e.target.value)}
                style={{
                  width: '100%',
                  marginTop: 6,
                  padding: '9px 11px',
                  borderRadius: 'var(--r-sm)',
                  border: '1px solid var(--border-2)',
                  background: 'var(--surface)',
                  color: 'var(--ink)',
                  fontSize: '.88rem',
                }}
              >
                {topics.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="feedback-label" htmlFor="custom-debate-question">
                Optional Custom Question Override
              </label>
              <input
                id="custom-debate-question"
                type="text"
                value={customQuestion}
                onChange={(e) => setCustomQuestion(e.target.value)}
                placeholder="Ask any neutral cross-disciplinary question (AI, sovereign debt, energy, governance)…"
                style={{
                  width: '100%',
                  marginTop: 6,
                  padding: '9px 11px',
                  borderRadius: 'var(--r-sm)',
                  border: '1px solid var(--border-2)',
                  background: 'var(--surface)',
                  color: 'var(--ink)',
                  fontSize: '.88rem',
                }}
              />
            </div>

            <div>
              <span className="feedback-label">
                Selected Debaters ({selectedSlugs.length}/4)
              </span>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7, marginTop: 8 }}>
                {selectedSlugs.map((slug) => {
                  const m = bySlug.get(slug);
                  if (!m) return null;
                  return (
                    <button
                      key={slug}
                      type="button"
                      className="catchip active"
                      onClick={() => toggleMindSelection(slug)}
                      title="Click to remove (minimum 2)"
                    >
                      {m.name} ×
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              className="btn btn-primary"
              onClick={handleRunDebate}
              disabled={simulating}
            >
              <Icon name="spark" size={15} stroke={2} />
              {simulating ? 'Simulating Cited Exchange…' : 'Generate Cited Exchange'}
            </button>

            {debateNotice && (
              <p
                role="status"
                style={{
                  margin: 0,
                  padding: '8px 11px',
                  borderRadius: 'var(--r-sm)',
                  background: 'var(--accent-soft)',
                  color: 'var(--ink)',
                  fontSize: '.8rem',
                }}
              >
                {debateNotice}
              </p>
            )}

            <p style={{ margin: 0, fontSize: '.76rem', color: 'var(--muted)' }}>
              {debate.disclosure}
            </p>
          </div>

          <div className="panel panel-pad" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div>
              <span className="data-status">{debate.topic.primaryRecordAnchor}</span>
              <h3 style={{ margin: '8px 0 4px', fontSize: '1.14rem' }}>{debate.topic.question}</h3>
            </div>

            {debate.rounds.map((round) => (
              <div key={round.roundNumber} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <h4 style={{ margin: 0, fontSize: '.86rem', color: 'var(--primary-deep)' }}>
                  {round.roundTitle}
                </h4>
                {round.turns.map((turn) => (
                  <div key={`${round.roundNumber}-${turn.mindSlug}`} className="debate-turn">
                    <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 }}>
                      <b>
                        {turn.mindName} ·{' '}
                        <span style={{ fontWeight: 500, color: 'var(--muted)' }}>
                          {turn.eraLabel} · {turn.domain}
                        </span>
                      </b>
                      <span className="cite">{turn.citedWork}</span>
                    </div>
                    <p style={{ margin: 0, fontSize: '.88rem', lineHeight: 1.55, color: 'var(--ink-soft)' }}>
                      {turn.argument}
                    </p>
                  </div>
                ))}
              </div>
            ))}

            <div className="digest-tldr" style={{ marginBottom: 0 }}>
              <span className="tldr-tag">Correlated Common Ground</span>
              <div>{debate.correlatedCommonGround}</div>
            </div>
          </div>
        </section>

        <div className="section-head">
          <h2>Browse All 2,000 Minds</h2>
          <span className="sub">
            Showing {visibleMinds.length} of {matchingMinds.length} matching profiles
          </span>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 14 }}>
          <button
            type="button"
            className={`catchip ${eraFilter === 'all' ? 'active' : ''}`}
            onClick={() => {
              setEraFilter('all');
              setVisibleCount(24);
            }}
          >
            All 2,000
          </button>
          <button
            type="button"
            className={`catchip ${eraFilter === 'historical_1000' ? 'active' : ''}`}
            onClick={() => {
              setEraFilter('historical_1000');
              setVisibleCount(24);
            }}
          >
            Historical 1,000
          </button>
          <button
            type="button"
            className={`catchip ${eraFilter === 'contemporary_1000' ? 'active' : ''}`}
            onClick={() => {
              setEraFilter('contemporary_1000');
              setVisibleCount(24);
            }}
          >
            Contemporary 1,000
          </button>
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setVisibleCount(24);
            }}
            placeholder="Search 2,000 minds, frameworks, or published works…"
            style={{
              flex: '1 1 240px',
              padding: '7px 13px',
              borderRadius: 'var(--r-pill)',
              border: '1px solid var(--border-2)',
              background: 'var(--surface)',
              color: 'var(--ink)',
              fontSize: '.85rem',
            }}
          />
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7, marginBottom: 18 }}>
          <button
            type="button"
            className={`catchip ${domainFilter === 'all' ? 'active' : ''}`}
            onClick={() => {
              setDomainFilter('all');
              setVisibleCount(24);
            }}
          >
            All Domains
          </button>
          {domains.map((dom) => (
            <button
              key={dom}
              type="button"
              className={`catchip ${domainFilter === dom ? 'active' : ''}`}
              onClick={() => {
                setDomainFilter(dom);
                setVisibleCount(24);
              }}
            >
              {dom}
            </button>
          ))}
        </div>

        {matchingMinds.length === 0 ? (
          <div
            role="status"
            style={{
              padding: '28px 20px',
              textAlign: 'center',
              background: 'var(--surface)',
              border: '1px solid var(--border)',
              borderRadius: 'var(--r-md)',
              color: 'var(--muted)',
              fontSize: '.92rem',
            }}
          >
            No minds match your current filters. Try clearing the search or choosing another domain.
          </div>
        ) : (
          <section className="minds-roster-grid" aria-label="2,000 Minds Roster">
            {visibleMinds.map((mind) => {
              const isSelected = selectedSlugs.includes(mind.slug);
              return (
                <article
                  key={mind.slug}
                  className={`mind-card ${isSelected ? 'selected' : ''}`}
                >
                  <div className="mind-card-head">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={mind.avatarUrl}
                      alt={mind.name}
                      className="mind-avatar"
                      loading="lazy"
                    />
                    <div style={{ minWidth: 0 }}>
                      <span className="mono" style={{ fontSize: '.7rem', color: 'var(--primary-deep)' }}>
                        {mind.era === 'historical_1000' ? 'HISTORICAL' : 'CONTEMPORARY'} #{mind.rank}
                      </span>
                      <h3 style={{ margin: '2px 0', fontSize: '1rem' }}>{mind.name}</h3>
                      <span style={{ fontSize: '.76rem', color: 'var(--muted)' }}>
                        {mind.contextLine} · {mind.domain}
                      </span>
                    </div>
                  </div>

                  <p style={{ margin: 0, fontSize: '.84rem', color: 'var(--ink-soft)', lineHeight: 1.45 }}>
                    <b>Framework:</b> {mind.signatureFramework}
                  </p>
                  <span className="mono" style={{ fontSize: '.73rem', color: 'var(--muted)' }}>
                    Anchor: {mind.publishedAnchor}
                  </span>

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 'auto', paddingTop: 6 }}>
                    <button
                      type="button"
                      className={`btn btn-sm ${isSelected ? 'btn-primary' : 'btn-ghost'}`}
                      onClick={() => toggleMindSelection(mind.slug)}
                    >
                      {isSelected ? 'In Debate Panel ✓' : '+ Add to Debate'}
                    </button>
                  </div>
                </article>
              );
            })}
          </section>
        )}

        {visibleCount < matchingMinds.length && (
          <div style={{ display: 'flex', justifyContent: 'center', marginTop: 22 }}>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setVisibleCount((c) => c + 48)}
            >
              Load More Minds ({matchingMinds.length - visibleCount} remaining)
            </button>
          </div>
        )}
      </main>
    </div>
  );
}
