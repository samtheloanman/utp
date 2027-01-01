'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AI_FRAMEWORKS,
  CITIZEN_AI_BLUEPRINT,
  filterFrameworkRelations,
  type FrameworkRelationType,
} from '@/data/aiLegislation';

const RELATION_BADGE: Record<
  FrameworkRelationType,
  { label: string; bg: string; fg: string }
> = {
  harmonizes: { label: 'Harmonizes With', bg: 'var(--for-soft)', fg: 'var(--for)' },
  operationalizes: {
    label: 'Operationalizes via Standard',
    bg: 'var(--primary-soft)',
    fg: 'var(--primary-deep)',
  },
  extends: { label: 'Extends Across Borders', bg: 'var(--accent-soft)', fg: 'var(--ink)' },
  diverges: { label: 'Diverges / Conflicts', bg: 'var(--against-soft)', fg: 'var(--against)' },
};

export function AiLegislationExplorer() {
  const [selectedFramework, setSelectedFramework] = useState<string>('all');
  const [selectedRelationType, setSelectedRelationType] = useState<FrameworkRelationType | 'all'>(
    'all',
  );

  const visibleFrameworks = useMemo(
    () =>
      selectedFramework === 'all'
        ? AI_FRAMEWORKS
        : AI_FRAMEWORKS.filter((f) => f.id === selectedFramework),
    [selectedFramework],
  );

  const visibleRelations = useMemo(
    () => filterFrameworkRelations(selectedFramework, selectedRelationType),
    [selectedFramework, selectedRelationType],
  );

  const nameById = useMemo(
    () => Object.fromEntries(AI_FRAMEWORKS.map((f) => [f.id, f.shortName])),
    [],
  );

  return (
    <div style={{ marginTop: '2rem' }}>
      <section
        style={{
          padding: '1.5rem',
          borderRadius: 'var(--r-lg)',
          background: 'var(--surface)',
          border: '1px solid var(--border)',
          marginBottom: '1.5rem',
        }}
        aria-labelledby="ai-statutes-heading"
      >
        <span
          className="mono"
          style={{
            fontSize: '0.75rem',
            fontWeight: 700,
            textTransform: 'uppercase',
            color: 'var(--primary-deep)',
          }}
        >
          4 · Global Statutes, Standards &amp; Regulatory Relationships
        </span>
        <h2
          id="ai-statutes-heading"
          style={{ margin: '0.35rem 0 0.5rem', fontSize: '1.45rem', color: 'var(--ink)' }}
        >
          Existing AI Laws, Frameworks &amp; Cross-Jurisdiction Crosswalk
        </h2>
        <p style={{ margin: '0 0 1rem', color: 'var(--ink-soft)', fontSize: '0.94rem' }}>
          Filter every major enacted statute, international treaty, and technical standard to trace
          where compliance harmonizes, operationalizes, or diverges.
        </p>

        <div
          role="group"
          aria-label="Filter AI regulatory regime"
          style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem', marginBottom: '1.25rem' }}
        >
          <button
            type="button"
            className={`catchip${selectedFramework === 'all' ? ' active' : ''}`}
            aria-pressed={selectedFramework === 'all'}
            onClick={() => setSelectedFramework('all')}
          >
            All 6 Regimes
          </button>
          {AI_FRAMEWORKS.map((fw) => (
            <button
              key={fw.id}
              type="button"
              className={`catchip${selectedFramework === fw.id ? ' active' : ''}`}
              aria-pressed={selectedFramework === fw.id}
              style={{ maxWidth: '100%', height: 'auto', whiteSpace: 'normal', overflowWrap: 'anywhere' }}
              onClick={() => setSelectedFramework(fw.id)}
            >
              {fw.shortName}
            </button>
          ))}
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))',
            gap: '1rem',
          }}
        >
          {visibleFrameworks.map((fw) => (
            <article
              key={fw.id}
              style={{
                padding: '1.1rem',
                borderRadius: 'var(--r-md)',
                background: 'var(--surface-2)',
                border: '1px solid var(--border)',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.55rem',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: '0.5rem',
                  flexWrap: 'wrap',
                }}
              >
                <span
                  style={{
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    padding: '0.15rem 0.55rem',
                    borderRadius: 'var(--r-pill)',
                    background: 'var(--primary-soft)',
                    color: 'var(--primary-deep)',
                  }}
                >
                  {fw.bindingLevel}
                </span>
                <span className="mono" style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>
                  {fw.enactedYear}
                </span>
              </div>

              <h3 style={{ margin: 0, fontSize: '1.08rem', color: 'var(--ink)' }}>
                {fw.shortName}
              </h3>
              <div className="mono" style={{ fontSize: '0.76rem', color: 'var(--muted)' }}>
                {fw.officialCitation} · {fw.jurisdiction}
              </div>

              <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--ink-soft)' }}>
                <strong>Trigger:</strong> {fw.triggerMechanism}
              </p>
              <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--ink-soft)' }}>
                <strong>Enforcement:</strong> {fw.enforcementAndPenalties}
              </p>

              <ul
                style={{
                  margin: '0.2rem 0',
                  paddingLeft: '1.1rem',
                  fontSize: '0.84rem',
                  color: 'var(--ink)',
                }}
              >
                {fw.keyProvisions.map((p) => (
                  <li key={p} style={{ marginBottom: '0.25rem' }}>
                    {p}
                  </li>
                ))}
              </ul>

              <div
                style={{
                  padding: '0.55rem 0.7rem',
                  borderRadius: 'var(--r-sm)',
                  background: 'var(--accent-soft)',
                  fontSize: '0.8rem',
                  color: 'var(--ink)',
                }}
              >
                <strong>Known Gap:</strong> {fw.gaps[0]}
              </div>

              <a
                href={fw.sourceUrl}
                target="_blank"
                rel="nofollow noopener noreferrer"
                style={{
                  marginTop: 'auto',
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  color: 'var(--primary-deep)',
                  textDecoration: 'underline',
                }}
              >
                Official statutory / standard text ↗
              </a>
            </article>
          ))}
        </div>
      </section>

      {/* Cross-Jurisdiction Relationship Matrix */}
      <section
        style={{
          padding: '1.5rem',
          borderRadius: 'var(--r-lg)',
          background: 'var(--surface)',
          border: '1px solid var(--border)',
          marginBottom: '1.5rem',
        }}
        aria-labelledby="ai-relations-heading"
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '0.75rem',
            marginBottom: '1rem',
          }}
        >
          <div>
            <h3 id="ai-relations-heading" style={{ margin: 0, fontSize: '1.2rem', color: 'var(--ink)' }}>
              Regulatory Relationship &amp; Conflict Graph ({visibleRelations.length})
            </h3>
            <p style={{ margin: '0.25rem 0 0', fontSize: '0.86rem', color: 'var(--muted)' }}>
              How international treaties, national statutes, and technical standards interact.
            </p>
          </div>

          <div role="group" aria-label="Filter relationship type" style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
            {(['all', 'harmonizes', 'operationalizes', 'extends', 'diverges'] as const).map((t) => (
              <button
                key={t}
                type="button"
                className={`catchip${selectedRelationType === t ? ' active' : ''}`}
                onClick={() => setSelectedRelationType(t)}
              >
                {t === 'all' ? 'All Edges' : RELATION_BADGE[t].label}
              </button>
            ))}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
          {visibleRelations.map((rel) => {
            const badge = RELATION_BADGE[rel.type];
            return (
              <div
                key={rel.id}
                style={{
                  padding: '0.85rem 1rem',
                  borderRadius: 'var(--r-md)',
                  border: '1px solid var(--border)',
                  background: 'var(--surface-2)',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    flexWrap: 'wrap',
                    marginBottom: '0.35rem',
                  }}
                >
                  <span style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--ink)' }}>
                    {nameById[rel.fromId]}
                  </span>
                  <span
                    style={{
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      padding: '0.15rem 0.55rem',
                      borderRadius: 'var(--r-pill)',
                      background: badge.bg,
                      color: badge.fg,
                    }}
                  >
                    {badge.label} →
                  </span>
                  <span style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--ink)' }}>
                    {nameById[rel.toId]}
                  </span>
                </div>
                <div style={{ fontWeight: 600, fontSize: '0.9rem', color: 'var(--primary-deep)' }}>
                  {rel.label}
                </div>
                <p style={{ margin: '0.25rem 0 0', fontSize: '0.85rem', color: 'var(--ink-soft)' }}>
                  {rel.explanation}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* What AI Legislation Should Look Like: 4-Plank Citizen Blueprint */}
      <section
        style={{
          padding: '1.5rem',
          borderRadius: 'var(--r-lg)',
          background: 'var(--surface)',
          border: '1px solid var(--primary)',
        }}
        aria-labelledby="ai-blueprint-heading"
      >
        <span
          className="mono"
          style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--primary-deep)' }}
        >
          5 · Citizen Legislative Blueprint
        </span>
        <h3
          id="ai-blueprint-heading"
          style={{ margin: '0.3rem 0 0.5rem', fontSize: '1.3rem', color: 'var(--ink)' }}
        >
          What People-First AI Legislation Should Look Like
        </h3>
        <p style={{ margin: '0 0 1rem', fontSize: '0.9rem', color: 'var(--ink-soft)' }}>
          Synthesizing the strongest enforceable citizen rights from CETS No. 225, NIST AI RMF, and
          state transparency laws while eliminating regulatory-capture bottlenecks:
        </p>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
            gap: '0.9rem',
            marginBottom: '1.1rem',
          }}
        >
          {CITIZEN_AI_BLUEPRINT.map((plank) => (
            <div
              key={plank.id}
              style={{
                padding: '0.95rem',
                borderRadius: 'var(--r-md)',
                background: 'var(--surface-2)',
                border: '1px solid var(--border)',
              }}
            >
              <h4 style={{ margin: '0 0 0.35rem', fontSize: '0.98rem', color: 'var(--ink)' }}>
                {plank.title}
              </h4>
              <p style={{ margin: '0 0 0.4rem', fontSize: '0.82rem', color: 'var(--primary-deep)', fontWeight: 600 }}>
                {plank.problemSolved}
              </p>
              <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--ink-soft)' }}>
                {plank.mechanism}
              </p>
            </div>
          ))}
        </div>

        <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
          <Link href="/debates" className="btn btn-primary btn-sm">
            Debate AI Legislation Architecture
          </Link>
        </div>
      </section>
    </div>
  );
}
