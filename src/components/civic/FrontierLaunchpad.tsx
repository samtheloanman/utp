'use client';

import React from 'react';
import Link from 'next/link';

const PILLAR_CARDS = [
  {
    tag: '01 · AI Legislation Matrix',
    title: 'Global AI Laws, Treaties & Relationships',
    summary:
      'Compare EU AI Act, US NIST AI RMF, State AI Acts (CO SB 24-205 / CA SB 942), CoE CETS 225, OECD, and China CAC — plus our 4-plank Citizen Blueprint.',
    href: '/learn/ai',
    cta: 'Inspect AI Crosswalk →',
  },
  {
    tag: '02 · Bitcoin L2 & PQE AutoResearch',
    title: 'Post-Quantum Transition & Hash-Power Verification',
    summary:
      'Audit Chain 31 Rootstock contracts, test UTXO Shor exposure, and run the AutoResearch evaluator across NIST FIPS 204/205, ZK anchors, and Stratum V2.',
    href: '/learn/bitcoin',
    cta: 'Run Bitcoin AutoResearch →',
  },
  {
    tag: '03 · Hosted Debate Floor',
    title: 'Host Cited Oxford Debates & Track Persuasion',
    summary:
      'Launch structured debates requiring https:// primary sources, automatic source bias/factuality profiling, and before-vs-after stance polling.',
    href: '/debates',
    cta: 'Host or Join a Debate →',
  },
  {
    tag: '04–06 · Legislative Integrity & Clean Bills',
    title: 'Audit Past & Pending Bills for Fraud & Promote Clean Law',
    summary:
      'Review OIG/GAO post-enactment fraud findings, scan new bills for omnibus riders and sole-source waivers, and sponsor People-First clean statutes.',
    href: '/audit',
    cta: 'Open Integrity Scanner →',
  },
  {
    tag: '08 · Strategy & Architecture Deck',
    title: 'Interactive Civic Glass-Teal Deck',
    summary:
      'Present all eight frontier civic pillars, four-layer trust architecture, and Chain 31 contract telemetry with keyboard slide controls.',
    href: '/deck',
    cta: 'Present Interactive Deck →',
  },
] as const;

export function FrontierLaunchpad() {
  return (
    <section aria-labelledby="frontier-pillars-heading" style={{ marginTop: '2rem', marginBottom: '2rem' }}>
      <div className="section-head">
        <h2 id="frontier-pillars-heading">Key Civic Pillars &amp; Research Modules</h2>
        <span className="sub">Primary-sourced blueprints · deliberative oversight</span>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(265px, 1fr))',
          gap: '1rem',
        }}
      >
        {PILLAR_CARDS.map((card) => (
          <article
            key={card.href}
            className="panel panel-pad"
            style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}
          >
            <span
              className="mono"
              style={{
                fontSize: '0.73rem',
                fontWeight: 700,
                color: 'var(--primary-deep)',
              }}
            >
              {card.tag}
            </span>
            <h3 style={{ margin: 0, fontSize: '1.06rem', color: 'var(--ink)' }}>{card.title}</h3>
            <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--ink-soft)', lineHeight: 1.5 }}>
              {card.summary}
            </p>
            <div style={{ marginTop: 'auto', paddingTop: '0.45rem' }}>
              <Link href={card.href} className="btn btn-ghost btn-sm" style={{ textDecoration: 'none' }}>
                {card.cta}
              </Link>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
