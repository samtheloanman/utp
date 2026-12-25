'use client';

import React, { useEffect, useState } from 'react';
import {
  SPECTRUM_BANDS,
  computeSpectrumPollSummary,
  getSeededSpectrumPolls,
  type SpectrumBand,
  type SpectrumPollSummary,
} from '@/lib/civic/spectrumPolling';

interface LeftRightMeterProps {
  autoSync?: boolean;
}

export function LeftRightMeter({ autoSync = true }: LeftRightMeterProps) {
  const [summaries, setSummaries] = useState<SpectrumPollSummary[]>(() =>
    getSeededSpectrumPolls().map(computeSpectrumPollSummary),
  );
  const [activePollIndex, setActivePollIndex] = useState(0);
  const [selectedBand, setSelectedBand] = useState<SpectrumBand>('center');
  const [displayMode, setDisplayMode] = useState<'balanced' | 'raw'>('balanced');
  const [votedByPoll, setVotedByPoll] = useState<Record<string, string>>({});
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!autoSync || typeof fetch !== 'function') return;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    fetch('/api/polls/spectrum', { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { polls?: unknown } | null) => {
        if (!controller.signal.aborted && Array.isArray(data?.polls) && data.polls.length > 0) {
          setSummaries(data.polls as SpectrumPollSummary[]);
        }
      })
      .catch(() => {
        /* Fallback to seeded deterministic summaries */
      })
      .finally(() => clearTimeout(timer));
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [autoSync]);

  const poll = summaries[activePollIndex] ?? summaries[0];
  if (!poll) return null;

  async function handleCastSpectrumVote(optionId: string) {
    if (busy) return;
    setBusy(true);
    setStatusMessage('');
    try {
      const res = await fetch('/api/polls/spectrum', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({
          pollId: poll.id,
          optionId,
          band: selectedBand,
        }),
      });
      const data = (await res.json().catch(() => null)) as {
        poll?: SpectrumPollSummary;
        error?: string;
      } | null;

      if (!res.ok || !data?.poll) {
        setStatusMessage(data?.error ?? 'Could not record spectrum perspective. Try again.');
        return;
      }

      setSummaries((prev) => prev.map((item) => (item.id === data.poll!.id ? data.poll! : item)));
      setVotedByPoll((prev) => ({ ...prev, [poll.id]: optionId }));
      const bandLabel = SPECTRUM_BANDS.find((b) => b.key === selectedBand)?.shortLabel ?? selectedBand;
      setStatusMessage(`Perspective recorded (${bandLabel} band). Tallies recalibrated.`);
    } catch {
      setStatusMessage('Network error while recording perspective.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section
      className="panel panel-pad"
      aria-labelledby="spectrum-meter-heading"
      style={{ marginTop: '1.75rem', marginBottom: '1.75rem' }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          gap: '0.75rem',
          flexWrap: 'wrap',
          marginBottom: '1rem',
        }}
      >
        <div>
          <span
            className="mono"
            style={{
              display: 'inline-block',
              fontSize: '0.74rem',
              fontWeight: 700,
              padding: '0.2rem 0.65rem',
              borderRadius: 'var(--r-pill)',
              background: 'var(--primary-soft)',
              color: 'var(--primary-deep)',
              border: '1px solid var(--border-2)',
              marginBottom: '0.45rem',
            }}
          >
            Off-chain sentiment · Spectrum-calibrated
          </span>
          <h2
            id="spectrum-meter-heading"
            style={{ margin: 0, fontSize: '1.35rem', color: 'var(--ink)' }}
          >
            Community Left–Right Spectrum Meter &amp; Bridging Consensus
          </h2>
          <p style={{ margin: '0.3rem 0 0', fontSize: '0.9rem', color: 'var(--ink-soft)' }}>
            Calibrate polling across five civic viewpoints so single-bubble surges never masquerade
            as public consensus.
          </p>
        </div>

        <div
          role="group"
          aria-label="Tally weighting mode"
          style={{ display: 'inline-flex', gap: '0.35rem' }}
        >
          <button
            type="button"
            className={`catchip${displayMode === 'balanced' ? ' active' : ''}`}
            aria-pressed={displayMode === 'balanced'}
            onClick={() => setDisplayMode('balanced')}
          >
            Spectrum-Balanced
          </button>
          <button
            type="button"
            className={`catchip${displayMode === 'raw' ? ' active' : ''}`}
            aria-pressed={displayMode === 'raw'}
            onClick={() => setDisplayMode('raw')}
          >
            Raw Tally
          </button>
        </div>
      </div>

      {/* Step 1: 5-Band Ideological Calibration Meter */}
      <div
        style={{
          padding: '0.85rem 1rem',
          borderRadius: 'var(--r-md)',
          background: 'var(--surface-2)',
          border: '1px solid var(--border)',
          marginBottom: '1rem',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '0.5rem',
            marginBottom: '0.55rem',
          }}
        >
          <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--ink)' }}>
            1. Select your civic perspective before voting:
          </span>
          <span className="mono" style={{ fontSize: '0.76rem', color: 'var(--muted)' }}>
            Sample Balance Index: {poll.balanceIndex}/100 · {poll.totalVoices} voices
          </span>
        </div>

        <div
          role="radiogroup"
          aria-label="Civic political spectrum"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))',
            gap: '0.45rem',
          }}
        >
          {SPECTRUM_BANDS.map((band) => {
            const active = selectedBand === band.key;
            const share = poll.bandDistributionPct[band.key] ?? 0;
            return (
              <button
                key={band.key}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setSelectedBand(band.key)}
                style={{
                  padding: '0.5rem 0.65rem',
                  borderRadius: 'var(--r-sm)',
                  border: active
                    ? '2px solid var(--primary-deep)'
                    : '1px solid var(--border-2)',
                  background: active ? 'var(--primary-soft)' : 'var(--surface)',
                  color: 'var(--ink)',
                  textAlign: 'left',
                  cursor: 'pointer',
                }}
              >
                <div style={{ fontSize: '0.82rem', fontWeight: 700 }}>{band.shortLabel}</div>
                <div className="mono" style={{ fontSize: '0.72rem', color: 'var(--muted)' }}>
                  {share}% of sample
                </div>
              </button>
            );
          })}
        </div>

        {poll.isSkewed && poll.underSampledBands.length > 0 && (
          <p
            role="note"
            style={{
              margin: '0.6rem 0 0',
              fontSize: '0.8rem',
              color: 'var(--ink-soft)',
              background: 'var(--accent-soft)',
              padding: '0.4rem 0.65rem',
              borderRadius: 'var(--r-sm)',
            }}
          >
            Sample skew notice: under-sampled viewpoints ({poll.underSampledBands.join(', ')}).
            Spectrum-Balanced mode reweights bands equally to reduce echo-chamber distortion.
          </p>
        )}
      </div>

      {/* Step 2: Topic Selector Tabs */}
      <div
        role="tablist"
        aria-label="Global priority spectrum polls"
        style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginBottom: '1rem' }}
      >
        {summaries.map((item, idx) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={idx === activePollIndex}
            className={`catchip${idx === activePollIndex ? ' active' : ''}`}
            onClick={() => {
              setActivePollIndex(idx);
              setStatusMessage('');
            }}
          >
            {item.topic}
          </button>
        ))}
      </div>

      {/* Active Poll Card */}
      <div>
        <h3 style={{ margin: '0 0 0.3rem', fontSize: '1.1rem', color: 'var(--ink)' }}>
          {poll.question}
        </h3>
        <p style={{ margin: '0 0 0.85rem', fontSize: '0.86rem', color: 'var(--muted)' }}>
          {poll.context}
        </p>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
          {poll.options.map((opt) => {
            const pct = displayMode === 'balanced' ? opt.balancedPct : opt.rawPct;
            const selected = votedByPoll[poll.id] === opt.id;
            return (
              <div
                key={opt.id}
                style={{
                  border: selected
                    ? '2px solid var(--primary-deep)'
                    : '1px solid var(--border)',
                  borderRadius: 'var(--r-md)',
                  padding: '0.75rem 0.9rem',
                  background: 'var(--surface)',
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
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleCastSpectrumVote(opt.id)}
                    style={{
                      background: 'none',
                      border: 'none',
                      padding: 0,
                      textAlign: 'left',
                      fontWeight: 600,
                      fontSize: '0.93rem',
                      color: 'var(--ink)',
                      cursor: 'pointer',
                      flex: '1 1 260px',
                    }}
                  >
                    {opt.label}
                  </button>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    {opt.isBridgingConsensus && (
                      <span
                        style={{
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          padding: '0.15rem 0.55rem',
                          borderRadius: 'var(--r-pill)',
                          background: 'var(--for-soft)',
                          color: 'var(--for)',
                        }}
                      >
                        Bridging Consensus ({opt.bridgingScore}%)
                      </span>
                    )}
                    <span className="mono" style={{ fontWeight: 700, color: 'var(--primary-deep)' }}>
                      {pct}%
                    </span>
                  </div>
                </div>

                <div
                  aria-hidden="true"
                  style={{
                    height: 7,
                    borderRadius: 'var(--r-pill)',
                    background: 'var(--bg-deep)',
                    marginTop: '0.5rem',
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      width: `${pct}%`,
                      height: '100%',
                      background: opt.isBridgingConsensus ? 'var(--for)' : 'var(--primary)',
                    }}
                  />
                </div>

                <div
                  className="mono"
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: '0.75rem',
                    marginTop: '0.45rem',
                    fontSize: '0.73rem',
                    color: 'var(--muted)',
                  }}
                >
                  {SPECTRUM_BANDS.map((b) => (
                    <span key={b.key}>
                      {b.shortLabel}: {opt.bandSharePct[b.key]}%
                    </span>
                  ))}
                  <span style={{ marginLeft: 'auto' }}>
                    Raw: {opt.rawPct}% ({opt.rawVotes}) · Balanced: {opt.balancedPct}%
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {statusMessage && (
          <p
            role="status"
            style={{
              marginTop: '0.75rem',
              marginBottom: 0,
              fontSize: '0.85rem',
              fontWeight: 600,
              color: 'var(--primary-deep)',
            }}
          >
            {statusMessage}
          </p>
        )}
      </div>
    </section>
  );
}
