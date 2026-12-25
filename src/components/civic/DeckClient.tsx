'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { AI_FRAMEWORKS } from '@/data/aiLegislation';
import { BITCOIN_L2_DEPLOYMENT } from '@/data/bitcoinLayer2Pqe';
import { PROMOTED_CLEAN_BILLS } from '@/data/legislativeAudits';
import { SPECTRUM_BANDS } from '@/data/spectrumPolls';

interface DeckSlide {
  num: string;
  tag: string;
  title: string;
  subtitle: string;
  bullets: readonly string[];
  telemetryTitle: string;
  telemetryItems: readonly { label: string; value: string }[];
  actionHref: string;
  actionLabel: string;
}

const SLIDES: readonly DeckSlide[] = [
  {
    num: '01',
    tag: 'Civic Trust Infrastructure',
    title: 'Uniting the People',
    subtitle:
      'Evidence-first civic intelligence, structured cross-partisan deliberation, calibrated global polling, and verifiable Bitcoin Layer-2 governance.',
    bullets: [
      'Separates primary statutory evidence, structural risk analysis, and community sentiment visually.',
      'Replaces social-media outrage loops with cited debates, spectrum-balanced polling, and cryptographic vote receipts.',
      'Built on Next.js 15, React 19, Supabase RLS, and OpenZeppelin v5 Governor + VoteAnchor on Rootstock.',
    ],
    telemetryTitle: 'Four-Layer Civic Stack',
    telemetryItems: [
      { label: 'Layer 1 · Evidence', value: 'Congress.gov, OpenStates, Legistar, OIG/GAO & Treaties' },
      { label: 'Layer 2 · Deliberation', value: 'Oxford Cited Debates + Pre/Post Persuasion Shift' },
      { label: 'Layer 3 · Calibration', value: '5-Band Left–Right De-Skewing & Bridging Consensus' },
      { label: 'Layer 4 · Settlement', value: 'Rootstock Chain 31 Merkle VoteAnchor + UtPTimelock' },
    ],
    actionHref: '/',
    actionLabel: 'Open Civic Hub →',
  },
  {
    num: '02',
    tag: 'Pillar 1 · Global Technology Law',
    title: 'What AI Legislation Should Look Like',
    subtitle:
      'A complete statutory crosswalk across 6 global regimes — regulating high-stakes deployment harms without outlawing open-weight research.',
    bullets: [
      `Maps ${AI_FRAMEWORKS.length} binding statutes, treaties, and standards: EU AI Act (Reg. 2024/1689), US NIST AI RMF, CO SB 24-205 / CA SB 942, CoE CETS 225, OECD/Seoul, and China CAC.`,
      'Traces exact legal edges: where NIST operationalizes state safe harbors and where fixed 10^25 FLOPs thresholds diverge.',
      'Advances a 4-plank Citizen Blueprint: Use-case liability, accredited CBRN/cyber red-teaming, cryptographic media provenance, and open R&D safe harbors.',
    ],
    telemetryTitle: 'Statutory Crosswalk Coverage',
    telemetryItems: AI_FRAMEWORKS.slice(0, 4).map((fw) => ({
      label: fw.shortName,
      value: `${fw.officialCitation} (${fw.bindingLevel})`,
    })),
    actionHref: '/learn/ai',
    actionLabel: 'Explore AI Legislation Matrix →',
  },
  {
    num: '03',
    tag: 'Pillar 2 · Bitcoin Layer-2 & Quantum Security',
    title: 'Bitcoin L2 Deployment, Post-Quantum Transition & Hash-Power Resilience',
    subtitle:
      'Merge-mined Rootstock Chain 31 settlement today + crypto-agile NIST FIPS 204/205 migration and AutoResearch verification modeling.',
    bullets: [
      `Deployed on Rootstock Testnet (Chain ${BITCOIN_L2_DEPLOYMENT.chainId}, Block #${BITCOIN_L2_DEPLOYMENT.deploymentBlock.toLocaleString('en-US')}) with zero deployer privilege and UtPTimelock root control.`,
      'GovernancePlugin enforces IPQVerifier hybrid signing (secp256k1 + PQ signature) with ZK batch anchoring to compress 2.4KB–7.8KB PQ witnesses.',
      'AutoResearch engine evaluates FIPS 204 (ML-DSA), FIPS 205 (SLH-DSA P2QRH vaults), STARK validity rollups, and Stratum V2 decentralized mining templates.',
    ],
    telemetryTitle: 'Chain 31 Verified Contract Telemetry',
    telemetryItems: [
      { label: 'DAO Kernel', value: BITCOIN_L2_DEPLOYMENT.contracts.DAO },
      { label: 'GovernancePlugin (IPQVerifier)', value: BITCOIN_L2_DEPLOYMENT.contracts.GovernancePlugin },
      { label: 'VoteAnchor (Merkle Roots)', value: BITCOIN_L2_DEPLOYMENT.contracts.VoteAnchor },
      { label: 'Chain 30 Mainnet Gate', value: 'Gated on external audit & production PQ verifier' },
    ],
    actionHref: '/learn/bitcoin',
    actionLabel: 'Run Bitcoin PQE AutoResearch →',
  },
  {
    num: '04',
    tag: 'Pillar 3 · Structured Deliberation',
    title: 'Host Cited Civic Debates & Measure Persuasion',
    subtitle:
      'Oxford-format debates where every thesis and rebuttal requires a primary https:// source citation.',
    bullets: [
      'Citizens and experts can host structured debates across AI Legislation, Bitcoin & PQE, Legislative Audit, and Cost of Living.',
      'Automatic domain verification distinguishes Primary Public Records (.gov, .europa.eu, .coe.int) and applies media bias/factuality profiles.',
      'Before-and-after stance polling quantifies real argument persuasion rather than raw click volume.',
    ],
    telemetryTitle: 'Debate Trust Rules',
    telemetryItems: [
      { label: 'Citation Gate', value: 'Mandatory https:// source URL enforced at API edge' },
      { label: 'Source Profiling', value: 'Primary Statutory Record + AllSides/MBFC Bias Map' },
      { label: 'Persuasion Metric', value: 'Pre-Debate vs. Post-Debate Net Shift (Off-chain)' },
      { label: 'Formats', value: 'Oxford 3-Round · Rapid Policy Clash · Citizen Cross-Exam' },
    ],
    actionHref: '/debates',
    actionLabel: 'Enter Hosted Debate Floor →',
  },
  {
    num: '05',
    tag: 'Pillars 4 & 5 · Anti-Corruption Oversight',
    title: 'Audit Past & Pending Legislation for Fraud and Capture',
    subtitle:
      'Pairing Inspector General / GAO post-enactment forensics with a 6-vector pre-vote corruption risk scanner.',
    bullets: [
      'Past Enacted Audits synthesize SBA OIG, GAO High-Risk, and GASB 77 findings on waived upfront verification, no-bid extensions, and opaque tax abatements.',
      'New Legislation Scanner flags omnibus rider bundling, <72h rushed floor votes, sole-source procurement waivers, IG exemptions, and bespoke incumbent carve-outs.',
      'Maintains strict epistemic honesty: structural risk flags are separated from legal findings of guilt and paired with exact statutory fixes.',
    ],
    telemetryTitle: '6 Structural Risk Vectors',
    telemetryItems: [
      { label: 'Vector 1–2', value: 'Omnibus Rider / <72h Rush · No-Bid Procurement Waiver' },
      { label: 'Vector 3–4', value: 'OIG / Judicial Review Exemption · Incumbent Carve-Out' },
      { label: 'Vector 5–6', value: 'Missing CBO Fiscal Note · Beneficial-Owner Opacity' },
      { label: 'Output', value: '0–100 Integrity Score + Statutory Remediation Clause' },
    ],
    actionHref: '/audit',
    actionLabel: 'Launch Legislative Integrity Scanner →',
  },
  {
    num: '06',
    tag: 'Pillar 6 · Constructive Civic Action',
    title: 'Promote Clean Legislation Built for the People',
    subtitle:
      'Turning oversight into positive momentum behind single-subject, competitive, high-consensus public bills.',
    bullets: [
      '5-point People’s Charter evaluates single-subject clarity, open competitive bidding, OIG audit + sunset clauses, beneficial-owner disclosure, and fiscal notes.',
      'One-click Copy Cited Citizen Brief generates plain-language, source-linked summaries for community outreach and local clubs.',
      'Direct prefill bridge into /propose and embeddable ballot cards (/embed/ballot/[id]) lets communities rally behind clean statutes.',
    ],
    telemetryTitle: 'Flagship People’s Charter Templates',
    telemetryItems: PROMOTED_CLEAN_BILLS.map((b) => ({
      label: b.billNumber,
      value: `${b.title} (Integrity ${b.integrityScore}/100 · Bridging ${b.bridgingSupportPct}%)`,
    })),
    actionHref: '/audit',
    actionLabel: 'Promote Clean Legislation →',
  },
  {
    num: '07',
    tag: 'Pillar 7 · Accurate Global Polling',
    title: 'Community Left–Right Spectrum Meter & Bridging Consensus',
    subtitle:
      'Eliminating partisan echo-chamber distortion on the world’s highest-stakes policy choices.',
    bullets: [
      `5-band ideological calibration (${SPECTRUM_BANDS.map((b) => b.shortLabel).join(' · ')}) lets voters compare Raw Tallies against Equal-Band Reweighted Tallies.`,
      'Normalized Shannon-entropy Sample Balance Index automatically alerts citizens when any perspective is under-sampled.',
      'Cross-Spectrum Bridging Score highlights policies winning simultaneous majority support across Left, Independent, and Right voters.',
    ],
    telemetryTitle: 'Statistical De-Skewing Guarantees',
    telemetryItems: [
      { label: 'Equal-Band Reweighting', value: 'Prevents 10x turnout surge in 1 band from skewing result' },
      { label: 'Within-Wing Normalization', value: 'Balances sub-bands before macro-bloc consensus check' },
      { label: 'Bridging Threshold', value: 'Requires simultaneous support across Left, Center & Right' },
      { label: 'Transparency Label', value: 'Off-chain sentiment · Spectrum-calibrated' },
    ],
    actionHref: '/',
    actionLabel: 'Try the Spectrum Meter →',
  },
  {
    num: '08',
    tag: 'Pillar 8 · Verifiable Governance & Next Gates',
    title: 'Cryptographic Verification Today, Disciplined Mainnet Gates Tomorrow',
    subtitle:
      'Every vote surface is honestly labeled, publicly auditable, and engineered for zero-trust resilience.',
    bullets: [
      '/verify exposes live Rootstock Chain 31 VoteAnchor Merkle roots so any citizen can verify inclusion independently.',
      '/governance reads proposals directly from on-chain OpenZeppelin GovernorStorage eth_call state without trusting centralized indexers.',
      'Financial & Mainnet modules remain explicitly gated until external smart-contract audit, legal review, and production PQE verifier deployment conclude.',
    ],
    telemetryTitle: 'Live Verification Endpoints',
    telemetryItems: [
      { label: '/verify', value: 'Public Merkle Root & Chain 31 Receipt Verifier' },
      { label: '/governance', value: 'Direct RPC GovernorStorage & UtPTimelock Console' },
      { label: '/bills & /coverage', value: '4-Level Federal, State, County & Municipal Atlas' },
      { label: '/propose', value: 'Authenticated Citizen Issue & Clean-Bill Sponsorship' },
    ],
    actionHref: '/verify',
    actionLabel: 'Verify Chain 31 Anchors →',
  },
];

export function DeckClient() {
  const [index, setIndex] = useState(0);
  const [gridView, setGridView] = useState(false);

  const prev = useCallback(() => {
    setIndex((i) => (i > 0 ? i - 1 : SLIDES.length - 1));
  }, []);

  const next = useCallback(() => {
    setIndex((i) => (i < SLIDES.length - 1 ? i + 1 : 0));
  }, []);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'ArrowRight') next();
      if (e.key === 'ArrowLeft') prev();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [next, prev]);

  const slide = SLIDES[index];

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg)', color: 'var(--ink)' }}>
      {/* Top Civic Bar */}
      <header
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 20,
          background: 'var(--surface)',
          borderBottom: '1px solid var(--border)',
          padding: '0.85rem 1.5rem',
        }}
      >
        <div
          style={{
            maxWidth: 1160,
            margin: '0 auto',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '1rem',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
            <Link href="/" className="btn btn-ghost btn-sm">
              ← Civic Hub
            </Link>
            <span className="mono" style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--primary-deep)' }}>
              UTP Frontier Architecture &amp; Strategy Deck
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span className="mono" style={{ fontSize: '0.8rem', color: 'var(--muted)', marginRight: '0.35rem' }}>
              Slide {index + 1} of {SLIDES.length}
            </span>
            <button
              type="button"
              aria-label="Previous slide"
              className="btn btn-ghost btn-sm"
              onClick={prev}
            >
              ← Prev
            </button>
            <button
              type="button"
              aria-label="Next slide"
              className="btn btn-primary btn-sm"
              onClick={next}
            >
              Next →
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setGridView((g) => !g)}
            >
              {gridView ? 'Single Slide' : 'All Slides'}
            </button>
          </div>
        </div>
      </header>

      <main style={{ maxWidth: 1160, margin: '0 auto', padding: '2rem 1.5rem 4rem' }}>
        {/* Progress Rail */}
        <nav
          aria-label="Deck slide selector"
          style={{
            display: 'grid',
            gridTemplateColumns: `repeat(${SLIDES.length}, minmax(0, 1fr))`,
            gap: '0.4rem',
            marginBottom: '2rem',
          }}
        >
          {SLIDES.map((s, idx) => (
            <button
              key={s.num}
              type="button"
              aria-label={`Go to slide ${idx + 1}: ${s.title}`}
              aria-current={idx === index ? 'step' : undefined}
              onClick={() => {
                setIndex(idx);
                setGridView(false);
              }}
              style={{
                padding: '0.45rem 0.5rem',
                borderRadius: 'var(--r-sm)',
                border: idx === index ? '2px solid var(--primary-deep)' : '1px solid var(--border)',
                background: idx === index ? 'var(--primary-soft)' : 'var(--surface)',
                textAlign: 'left',
                cursor: 'pointer',
              }}
            >
              <div className="mono" style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--primary-deep)' }}>
                {s.num}
              </div>
              <div
                style={{
                  fontSize: '0.73rem',
                  fontWeight: 600,
                  color: 'var(--ink)',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
              >
                {s.title}
              </div>
            </button>
          ))}
        </nav>

        {gridView ? (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(270px, 1fr))',
              gap: '1rem',
            }}
          >
            {SLIDES.map((s, idx) => (
              <article
                key={s.num}
                role="button"
                tabIndex={0}
                aria-label={`${s.num} · ${s.tag}: ${s.title}`}
                className="panel panel-pad"
                style={{ cursor: 'pointer' }}
                onClick={() => {
                  setIndex(idx);
                  setGridView(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setIndex(idx);
                    setGridView(false);
                  }
                }}
              >
                <span className="mono" style={{ fontSize: '0.78rem', fontWeight: 800, color: 'var(--primary-deep)' }}>
                  {s.num} · {s.tag}
                </span>
                <h2 style={{ margin: '0.35rem 0 0.45rem', fontSize: '1.1rem', color: 'var(--ink)' }}>
                  {s.title}
                </h2>
                <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--ink-soft)' }}>
                  {s.subtitle}
                </p>
              </article>
            ))}
          </div>
        ) : (
          /* Asymmetric 62 / 38 Editorial Stage */
          <article
            className="panel"
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
              overflow: 'hidden',
            }}
          >
            <div style={{ padding: '2.25rem', borderRight: '1px solid var(--border)' }}>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.75rem', marginBottom: '0.75rem' }}>
                <span
                  className="mono"
                  style={{
                    fontSize: '2.4rem',
                    fontWeight: 800,
                    lineHeight: 1,
                    color: 'var(--primary)',
                  }}
                >
                  {slide.num}
                </span>
                <span
                  className="mono"
                  style={{
                    fontSize: '0.76rem',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    letterSpacing: '0.06em',
                    padding: '0.2rem 0.65rem',
                    borderRadius: 'var(--r-pill)',
                    background: 'var(--primary-soft)',
                    color: 'var(--primary-deep)',
                  }}
                >
                  {slide.tag}
                </span>
              </div>

              <h1
                style={{
                  margin: '0 0 0.75rem',
                  fontSize: '2.05rem',
                  lineHeight: 1.15,
                  letterSpacing: '-0.025em',
                  color: 'var(--ink)',
                }}
              >
                {slide.title}
              </h1>

              <p
                style={{
                  margin: '0 0 1.4rem',
                  fontSize: '1.03rem',
                  lineHeight: 1.55,
                  color: 'var(--ink-soft)',
                }}
              >
                {slide.subtitle}
              </p>

              <ul
                style={{
                  margin: '0 0 1.75rem',
                  paddingLeft: '1.2rem',
                  display: 'grid',
                  gap: '0.65rem',
                  fontSize: '0.93rem',
                  lineHeight: 1.5,
                  color: 'var(--ink)',
                }}
              >
                {slide.bullets.map((b) => (
                  <li key={b}>{b}</li>
                ))}
              </ul>

              <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap' }}>
                <Link href={slide.actionHref} className="btn btn-primary btn-sm">
                  {slide.actionLabel}
                </Link>
                <span className="mono" style={{ fontSize: '0.76rem', color: 'var(--muted)', alignSelf: 'center' }}>
                  Tip: Use ← / → arrow keys to present
                </span>
              </div>
            </div>

            {/* Right Asymmetric Evidence & Telemetry Column */}
            <aside
              style={{
                padding: '2.25rem',
                background: 'var(--surface-2)',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: '1rem',
              }}
            >
              <div>
                <div
                  className="mono"
                  style={{
                    fontSize: '0.74rem',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                    letterSpacing: '0.06em',
                    color: 'var(--primary-deep)',
                    marginBottom: '0.9rem',
                  }}
                >
                  {slide.telemetryTitle}
                </div>

                <div style={{ display: 'grid', gap: '0.7rem' }}>
                  {slide.telemetryItems.map((item) => (
                    <div
                      key={item.label}
                      style={{
                        padding: '0.8rem 0.95rem',
                        borderRadius: 'var(--r-md)',
                        background: 'var(--surface)',
                        border: '1px solid var(--border)',
                      }}
                    >
                      <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--muted)' }}>
                        {item.label}
                      </div>
                      <div
                        className="mono"
                        style={{
                          fontSize: '0.82rem',
                          fontWeight: 600,
                          color: 'var(--ink)',
                          marginTop: '0.2rem',
                          wordBreak: 'break-word',
                        }}
                      >
                        {item.value}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div
                style={{
                  padding: '0.8rem 0.95rem',
                  borderRadius: 'var(--r-sm)',
                  background: 'var(--accent-soft)',
                  fontSize: '0.78rem',
                  color: 'var(--ink)',
                }}
              >
                <strong>Civic Design Invariant:</strong> Every metric and vote surface on UtP
                discloses whether it is off-chain sentiment, wallet-signed, or binding on-chain.
              </div>
            </aside>
          </article>
        )}
      </main>
    </div>
  );
}
