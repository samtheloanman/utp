'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  BITCOIN_L2_DEPLOYMENT,
  classifyUtxoQuantumExposure,
  evaluateBitcoinProtocols,
  type UtxoScriptKind,
} from '@/lib/civic/bitcoinAutoresearch';

const SCRIPT_OPTIONS: ReadonlyArray<{ value: UtxoScriptKind; label: string }> = [
  { value: 'p2wpkh', label: 'SegWit P2WPKH (Hash-Locked · Unexposed Until Spend)' },
  { value: 'p2tr', label: 'Taproot P2TR (Tweaked x-only Pubkey On-Chain)' },
  { value: 'p2pk', label: 'Legacy P2PK (Raw secp256k1 Pubkey Exposed)' },
  { value: 'p2pkh', label: 'Legacy P2PKH (RIPEMD-160(SHA-256) Hash-Locked)' },
  { value: 'p2wsh', label: 'SegWit P2WSH Multisig (SHA-256 Script Hash)' },
  { value: 'pq-hybrid-vault', label: 'UtP Hybrid ECC + NIST FIPS 204/205 Commit-Reveal Vault' },
];

export function BitcoinAutoresearchClient() {
  const [scriptKind, setScriptKind] = useState<UtxoScriptKind>('p2wpkh');
  const [addressReused, setAddressReused] = useState(false);

  const [quantumUrgency, setQuantumUrgency] = useState(40);
  const [hashPowerResilience, setHashPowerResilience] = useState(30);
  const [bandwidthEfficiency, setBandwidthEfficiency] = useState(20);
  const [migrationReadiness, setMigrationReadiness] = useState(20);

  const exposure = useMemo(
    () => classifyUtxoQuantumExposure(scriptKind, addressReused),
    [scriptKind, addressReused],
  );

  const report = useMemo(
    () =>
      evaluateBitcoinProtocols({
        quantumUrgency,
        hashPowerResilience,
        bandwidthEfficiency,
        migrationReadiness,
      }),
    [quantumUrgency, hashPowerResilience, bandwidthEfficiency, migrationReadiness],
  );

  const riskBadgeStyle =
    exposure.riskLevel === 'quantum-hardened'
      ? { bg: 'var(--for-soft)', fg: 'var(--for)' }
      : exposure.riskLevel === 'moderate-transit'
        ? { bg: 'var(--accent-soft)', fg: 'var(--ink)' }
        : { bg: 'var(--against-soft)', fg: 'var(--against)' };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      {/* 1. Rootstock Chain 31 Live Deployment Telemetry & Honest Mainnet Gates */}
      <section
        style={{
          padding: '1.5rem',
          borderRadius: 'var(--r-lg)',
          background: 'var(--surface)',
          border: '1px solid var(--border)',
        }}
        aria-labelledby="btc-l2-ledger-heading"
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '0.75rem',
            flexWrap: 'wrap',
            marginBottom: '0.75rem',
          }}
        >
          <span
            className="mono"
            style={{
              fontSize: '0.74rem',
              fontWeight: 700,
              padding: '0.2rem 0.65rem',
              borderRadius: 'var(--r-pill)',
              background: 'var(--accent-soft)',
              color: 'var(--ink)',
              border: '1px solid var(--accent)',
            }}
          >
            Chain 31 Testnet Deployed · Chain 30 Mainnet Gated
          </span>
          <span className="mono" style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>
            Block #{BITCOIN_L2_DEPLOYMENT.deploymentBlock.toLocaleString('en-US')}
          </span>
        </div>

        <h2 id="btc-l2-ledger-heading" style={{ margin: '0 0 0.45rem', fontSize: '1.35rem', color: 'var(--ink)' }}>
          1. Bitcoin Layer-2 Deployment Status ({BITCOIN_L2_DEPLOYMENT.networkName})
        </h2>
        <p style={{ margin: '0 0 1rem', fontSize: '0.92rem', color: 'var(--ink-soft)' }}>
          UtP settles civic vote Merkle anchors and timelocked governance on Rootstock (merge-mined
          with Bitcoin SHA-256 hash power), with <span className="mono">IPQVerifier</span> and{' '}
          <span className="mono">castVoteHybrid</span> wired directly into{' '}
          <span className="mono">GovernancePlugin</span>.
        </p>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
            gap: '0.6rem',
            marginBottom: '1.1rem',
          }}
        >
          {Object.entries(BITCOIN_L2_DEPLOYMENT.contracts).map(([name, addr]) => (
            <div
              key={name}
              style={{
                padding: '0.65rem 0.85rem',
                borderRadius: 'var(--r-sm)',
                background: 'var(--surface-2)',
                border: '1px solid var(--border)',
              }}
            >
              <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--primary-deep)' }}>
                {name}
              </div>
              <div
                className="mono"
                style={{ fontSize: '0.74rem', color: 'var(--ink)', wordBreak: 'break-all' }}
              >
                {addr}
              </div>
            </div>
          ))}
        </div>

        <h3 style={{ margin: '0 0 0.55rem', fontSize: '1rem', color: 'var(--ink)' }}>
          Mainnet (Chain 30) &amp; Production PQE Promotion Gates
        </h3>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          {BITCOIN_L2_DEPLOYMENT.mainnetGates.map((g) => (
            <div
              key={g.id}
              style={{
                padding: '0.7rem 0.9rem',
                borderRadius: 'var(--r-sm)',
                border: '1px solid var(--border)',
                background: 'var(--surface-2)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap' }}>
                <strong style={{ fontSize: '0.88rem', color: 'var(--ink)' }}>{g.gate}</strong>
                <span
                  className="mono"
                  style={{
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    padding: '0.1rem 0.5rem',
                    borderRadius: 'var(--r-pill)',
                    background:
                      g.status === 'verified-testnet' ? 'var(--for-soft)' : 'var(--primary-soft)',
                    color:
                      g.status === 'verified-testnet' ? 'var(--for)' : 'var(--primary-deep)',
                  }}
                >
                  {g.status}
                </span>
              </div>
              <p style={{ margin: '0.25rem 0 0', fontSize: '0.83rem', color: 'var(--ink-soft)' }}>
                {g.detail}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* 2. UTXO Quantum Exposure Diagnostic */}
      <section
        style={{
          padding: '1.5rem',
          borderRadius: 'var(--r-lg)',
          background: 'var(--surface)',
          border: '1px solid var(--border)',
        }}
        aria-labelledby="utxo-pqe-heading"
      >
        <h2 id="utxo-pqe-heading" style={{ margin: '0 0 0.45rem', fontSize: '1.35rem', color: 'var(--ink)' }}>
          2. Post-Quantum Encryption (PQE) UTXO Exposure Diagnostic
        </h2>
        <p style={{ margin: '0 0 1rem', fontSize: '0.9rem', color: 'var(--ink-soft)' }}>
          Evaluate how Shor’s algorithm (discrete-log recovery on exposed <span className="mono">secp256k1</span> keys)
          and Grover’s search affect different Bitcoin output formats.
        </p>

        <div
          style={{
            display: 'flex',
            gap: '1rem',
            flexWrap: 'wrap',
            alignItems: 'center',
            marginBottom: '1rem',
          }}
        >
          <label style={{ flex: '1 1 300px', fontSize: '0.85rem', fontWeight: 600, color: 'var(--ink)' }}>
            Select UTXO / Account Format
            <select
              aria-label="Select UTXO script format"
              value={scriptKind}
              onChange={(e) => setScriptKind(e.target.value as UtxoScriptKind)}
              style={{
                display: 'block',
                width: '100%',
                marginTop: '0.3rem',
                padding: '0.55rem 0.7rem',
                borderRadius: 'var(--r-sm)',
                border: '1px solid var(--border-2)',
                background: 'var(--surface)',
              }}
            >
              {SCRIPT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <label
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              fontSize: '0.86rem',
              fontWeight: 600,
              color: 'var(--ink)',
              marginTop: '1rem',
            }}
          >
            <input
              type="checkbox"
              checked={addressReused}
              onChange={(e) => setAddressReused(e.target.checked)}
            />
            Address has previously spent an output (pubkey revealed)
          </label>
        </div>

        <div
          style={{
            padding: '1rem',
            borderRadius: 'var(--r-md)',
            background: riskBadgeStyle.bg,
            border: '1px solid var(--border-2)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.4rem' }}>
            <span
              className="mono"
              style={{ fontWeight: 800, fontSize: '0.85rem', color: riskBadgeStyle.fg }}
            >
              {exposure.riskLevel.toUpperCase()}
            </span>
            <span style={{ fontSize: '0.82rem', color: 'var(--ink)' }}>
              · Shor Exposed At Rest: <strong>{exposure.shorExposedAtRest ? 'Yes' : 'No'}</strong>
            </span>
          </div>
          <p style={{ margin: '0 0 0.4rem', fontSize: '0.88rem', color: 'var(--ink)' }}>
            <strong>Exposure Window:</strong> {exposure.vulnerabilityWindow}
          </p>
          <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--ink)' }}>
            <strong>Migration Action:</strong> {exposure.recommendedAction}
          </p>
        </div>
      </section>

      {/* 3. AutoResearch Protocol Evaluator (PQE + Hash-Power Verification) */}
      <section
        style={{
          padding: '1.5rem',
          borderRadius: 'var(--r-lg)',
          background: 'var(--surface)',
          border: '1px solid var(--primary)',
        }}
        aria-labelledby="btc-autoresearch-heading"
      >
        <span className="mono" style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--primary-deep)' }}>
          AutoResearch Frontier Evaluator
        </span>
        <h2 id="btc-autoresearch-heading" style={{ margin: '0.3rem 0 0.45rem', fontSize: '1.35rem', color: 'var(--ink)' }}>
          3. Bitcoin PQE, L2 Throughput &amp; Hash-Power Verification Trade-Off Engine
        </h2>
        <p style={{ margin: '0 0 1rem', fontSize: '0.9rem', color: 'var(--ink-soft)' }}>
          Adjust threat weights to synthesize the highest-scoring Layer-2 + Post-Quantum + transaction
          verification architecture when balancing large PQ signatures against post-halving hash-rate economics.
        </p>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
            gap: '0.85rem',
            padding: '1rem',
            borderRadius: 'var(--r-md)',
            background: 'var(--surface-2)',
            border: '1px solid var(--border)',
            marginBottom: '1rem',
          }}
        >
          <label style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--ink)' }}>
            Quantum Urgency ({quantumUrgency})
            <input
              aria-label="Quantum Urgency"
              type="range"
              min={0}
              max={100}
              value={quantumUrgency}
              onChange={(e) => setQuantumUrgency(Number(e.target.value))}
              style={{ width: '100%' }}
            />
          </label>
          <label style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--ink)' }}>
            Hash-Power Decline Resilience ({hashPowerResilience})
            <input
              aria-label="Hash-Power Decline Resilience"
              type="range"
              min={0}
              max={100}
              value={hashPowerResilience}
              onChange={(e) => setHashPowerResilience(Number(e.target.value))}
              style={{ width: '100%' }}
            />
          </label>
          <label style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--ink)' }}>
            Bandwidth &amp; Fee Efficiency ({bandwidthEfficiency})
            <input
              aria-label="Bandwidth & Fee Efficiency"
              type="range"
              min={0}
              max={100}
              value={bandwidthEfficiency}
              onChange={(e) => setBandwidthEfficiency(Number(e.target.value))}
              style={{ width: '100%' }}
            />
          </label>
          <label style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--ink)' }}>
            Immediate Migration Readiness ({migrationReadiness})
            <input
              aria-label="Immediate Migration Readiness"
              type="range"
              min={0}
              max={100}
              value={migrationReadiness}
              onChange={(e) => setMigrationReadiness(Number(e.target.value))}
              style={{ width: '100%' }}
            />
          </label>
        </div>

        <div
          style={{
            padding: '0.85rem 1rem',
            borderRadius: 'var(--r-md)',
            background: 'var(--primary-soft)',
            color: 'var(--ink)',
            fontSize: '0.88rem',
            marginBottom: '1rem',
          }}
        >
          <strong>AutoResearch Synthesis:</strong> {report.synthesis}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {report.ranked.map((cand, index) => (
            <article
              key={cand.id}
              style={{
                padding: '1rem',
                borderRadius: 'var(--r-md)',
                border: index === 0 ? '2px solid var(--primary-deep)' : '1px solid var(--border)',
                background: 'var(--surface-2)',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'baseline',
                  gap: '0.75rem',
                  flexWrap: 'wrap',
                }}
              >
                <h3 style={{ margin: 0, fontSize: '1.02rem', color: 'var(--ink)' }}>
                  #{index + 1} · {cand.name}
                </h3>
                <span className="mono" style={{ fontWeight: 800, color: 'var(--primary-deep)' }}>
                  {cand.weightedScore} / 100
                </span>
              </div>

              <div className="mono" style={{ fontSize: '0.75rem', color: 'var(--muted)', margin: '0.25rem 0 0.5rem' }}>
                {cand.layer} · Standards: {cand.nistStandards.join(', ')} · Witness: {cand.signatureFootprint}
              </div>

              <p style={{ margin: '0 0 0.5rem', fontSize: '0.86rem', color: 'var(--ink-soft)' }}>
                {cand.summary}
              </p>

              <div style={{ fontSize: '0.82rem', color: 'var(--ink)', marginBottom: '0.4rem' }}>
                <strong>Strength:</strong> {cand.tradeoffs.strength} ·{' '}
                <strong>Constraint:</strong> {cand.tradeoffs.constraint}
              </div>

              <a
                href={cand.primaryCitationUrl}
                target="_blank"
                rel="nofollow noopener noreferrer"
                style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--primary-deep)', textDecoration: 'underline' }}
              >
                Primary specification ↗
              </a>
            </article>
          ))}
        </div>

        <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap', marginTop: '1.15rem' }}>
          <Link href="/verify" className="btn btn-primary btn-sm">
            Verify Live Chain 31 Vote Anchors
          </Link>
          <Link href="/governance" className="btn btn-ghost btn-sm">
            Inspect UtP DAO Governor &amp; Timelock
          </Link>
          <Link href="/debates" className="btn btn-ghost btn-sm">
            Debate Bitcoin PQE Transition
          </Link>
        </div>
      </section>

      {/* 4. Structured Multi-Phase Execution Roadmap */}
      <section
        style={{
          padding: '1.5rem',
          borderRadius: 'var(--r-lg)',
          background: 'var(--surface)',
          border: '1px solid var(--border)',
        }}
        aria-labelledby="btc-roadmap-heading"
      >
        <span className="mono" style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--primary-deep)' }}>
          Actionable Engineering Plan · Weight-Calibrated Priority Tracks
        </span>
        <h2 id="btc-roadmap-heading" style={{ margin: '0.3rem 0 0.45rem', fontSize: '1.35rem', color: 'var(--ink)' }}>
          4. Multi-Phase Execution Roadmap: Bitcoin L2, PQE Transition &amp; Hash-Power Verification
        </h2>
        <p style={{ margin: '0 0 1rem', fontSize: '0.9rem', color: 'var(--ink-soft)' }}>
          Phased execution blueprint translating the top-ranked AutoResearch protocol into concrete
          smart-contract, post-quantum cryptography, transaction-verification, and Chain 30 Mainnet milestones.
        </p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          {report.executionRoadmap.map((step) => {
            const trackStyle =
              step.priorityTrack === 'immediate-priority'
                ? { bg: 'var(--for-soft)', fg: 'var(--for)' }
                : step.priorityTrack === 'accelerated'
                  ? { bg: 'var(--primary-soft)', fg: 'var(--primary-deep)' }
                  : { bg: 'var(--accent-soft)', fg: 'var(--ink)' };

            return (
              <article
                key={step.id}
                style={{
                  padding: '1rem 1.1rem',
                  borderRadius: 'var(--r-md)',
                  background: 'var(--surface-2)',
                  border: '1px solid var(--border)',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '0.6rem',
                    flexWrap: 'wrap',
                    marginBottom: '0.35rem',
                  }}
                >
                  <h3 style={{ margin: 0, fontSize: '1.02rem', color: 'var(--ink)' }}>
                    {step.title}
                  </h3>
                  <span
                    className="mono"
                    style={{
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      padding: '0.15rem 0.55rem',
                      borderRadius: 'var(--r-pill)',
                      background: trackStyle.bg,
                      color: trackStyle.fg,
                    }}
                  >
                    {step.priorityTrack}
                  </span>
                </div>

                <div className="mono" style={{ fontSize: '0.75rem', color: 'var(--muted)', marginBottom: '0.45rem' }}>
                  {step.horizon} · Targets: {step.targetContractsOrLayers.join(' · ')}
                </div>

                <p style={{ margin: '0 0 0.55rem', fontSize: '0.87rem', color: 'var(--ink)' }}>
                  {step.objective}
                </p>

                <ul style={{ margin: '0 0 0.55rem', paddingLeft: '1.15rem', fontSize: '0.84rem', color: 'var(--ink-soft)' }}>
                  {step.deliverables.map((d) => (
                    <li key={d} style={{ marginBottom: '0.25rem' }}>
                      {d}
                    </li>
                  ))}
                </ul>

                <div style={{ fontSize: '0.81rem', color: 'var(--primary-deep)', fontWeight: 600 }}>
                  Verification Gate: {step.verificationGate}
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
