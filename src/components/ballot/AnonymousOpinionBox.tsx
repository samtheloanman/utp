'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Shield, Lock, CheckCircle2, AlertCircle } from 'lucide-react';

export interface AnonymousOpinionOption {
  key: string;
  label: string;
}

export interface AnonymousOpinionBoxProps {
  ballotKey: string;
  options?: readonly AnonymousOpinionOption[];
  isClosed?: boolean;
}

export type VoteSurfaceKind = 'opinion' | 'binding';

const DEFAULT_OPTIONS: readonly AnonymousOpinionOption[] = [
  { key: 'for', label: 'For' },
  { key: 'against', label: 'Against' },
  { key: 'unsure', label: 'Unsure' },
];

const FETCH_TIMEOUT_MS = 8000;

/**
 * Explicit civic governance surface badge distinguishing off-chain non-binding
 * opinion surfaces from binding on-chain HumanPass governance votes.
 */
export function VoteSurfaceBadge({ surface }: { surface: VoteSurfaceKind }) {
  const isBinding = surface === 'binding';
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        fontSize: '0.72rem',
        fontWeight: 700,
        letterSpacing: '0.02em',
        padding: '3px 10px',
        borderRadius: 'var(--r-pill)',
        background: isBinding ? 'var(--for-soft)' : 'var(--primary-soft)',
        color: isBinding ? 'var(--for)' : 'var(--primary-deep)',
        border: `1px solid ${isBinding ? 'var(--for)' : 'var(--border-2)'}`,
        whiteSpace: 'nowrap',
      }}
    >
      {isBinding ? <Lock size={12} aria-hidden="true" /> : <Shield size={12} aria-hidden="true" />}
      {isBinding ? 'Binding (On-Chain)' : 'Opinion (Non-Binding)'}
    </span>
  );
}

interface TallyResponse {
  ballotKey: string;
  counts?: Record<string, number>;
  total?: number;
}

/**
 * Separate anonymous opinion voting surface for signed-out visitors.
 * Counts are stored and displayed apart from signed-in votes, never binding,
 * and never rewarded.
 */
export function AnonymousOpinionBox({
  ballotKey,
  options = DEFAULT_OPTIONS,
  isClosed = false,
}: AnonymousOpinionBoxProps) {
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [total, setTotal] = useState(0);
  const [closed, setClosed] = useState(isClosed);
  const [selected, setSelected] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadTallies = useCallback(async () => {
    try {
      const res = await fetch(`/api/ballot/anonymous-vote?ballotKey=${encodeURIComponent(ballotKey)}`, {
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
      if (!res.ok) return;
      const data = (await res.json()) as TallyResponse;
      setCounts(data.counts ?? {});
      setTotal(typeof data.total === 'number' ? data.total : 0);
    } catch (err) {
      console.error('Failed to load anonymous opinion tallies', { ballotKey, err: String(err) });
    }
  }, [ballotKey]);

  useEffect(() => {
    void loadTallies();
  }, [loadTallies]);

  const castAnonymous = async (choice: string) => {
    if (closed || submitting || selected !== null) return;
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/ballot/anonymous-vote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ballotKey, choice }),
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
      const payload = (await res.json().catch(() => ({}))) as TallyResponse & { error?: string };
      if (!res.ok) {
        if (res.status === 410) setClosed(true);
        setError(payload.error || 'Could not record anonymous opinion vote.');
        return;
      }
      setSelected(choice);
      setCounts(payload.counts ?? {});
      setTotal(typeof payload.total === 'number' ? payload.total : total + 1);
    } catch {
      setError('Could not record anonymous opinion vote. Try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      aria-label="Anonymous opinion vote"
      className="panel panel-pad"
      style={{
        marginTop: 18,
        background: 'var(--surface)',
        border: '1px solid var(--border)',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          flexWrap: 'wrap',
          marginBottom: 8,
        }}
      >
        <VoteSurfaceBadge surface="opinion" />
        <span
          className="mono"
          style={{
            fontSize: '0.74rem',
            color: 'var(--muted)',
            background: 'var(--surface-2)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--r-pill)',
            padding: '2px 9px',
          }}
        >
          {total} anonymous {total === 1 ? 'opinion' : 'opinions'}
        </span>
      </div>

      <h3 className="panel-title" style={{ marginTop: 4 }}>
        Anonymous Visitor Opinion
      </h3>
      <p className="panel-sub" style={{ marginBottom: 12 }}>
        No account required · separate tally from signed-in and Binding (On-Chain) votes
      </p>

      <div className="ballot-options" style={{ margin: '10px 0' }}>
        {options.map((opt) => {
          const count = counts[opt.key] ?? 0;
          const pct = total > 0 ? Math.round((count / total) * 100) : 0;
          const isPicked = selected === opt.key;
          return (
            <button
              key={opt.key}
              type="button"
              disabled={closed || submitting || selected !== null}
              aria-pressed={isPicked}
              className={`ballot-opt ${isPicked ? 'selected' : ''}`}
              onClick={() => castAnonymous(opt.key)}
            >
              <span className="opt-fill" style={{ width: `${pct}%` }} aria-hidden="true" />
              <span className="opt-text">{opt.label}</span>
              <span className="opt-count">
                {pct}% · {count}
              </span>
            </button>
          );
        })}
      </div>

      {closed && (
        <p style={{ fontSize: '0.8rem', color: 'var(--muted)', margin: '8px 0 0' }}>
          This opinion ballot is closed. Its per-ballot salt has been destroyed while aggregate counts remain visible.
        </p>
      )}

      {selected && !error && (
        <p
          role="status"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            fontSize: '0.82rem',
            fontWeight: 600,
            color: 'var(--for)',
            margin: '10px 0 0',
          }}
        >
          <CheckCircle2 size={14} aria-hidden="true" />
          Anonymous opinion recorded (counted separately).
        </p>
      )}

      {error && (
        <p
          role="alert"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            fontSize: '0.82rem',
            color: 'var(--against)',
            background: 'var(--against-soft)',
            border: '1px solid var(--against)',
            borderRadius: 'var(--r-sm)',
            padding: '8px 10px',
            margin: '10px 0 0',
          }}
        >
          <AlertCircle size={14} aria-hidden="true" />
          {error}
        </p>
      )}

      <p
        style={{
          fontSize: '0.74rem',
          lineHeight: 1.5,
          color: 'var(--muted)',
          margin: '12px 0 0',
          paddingTop: 10,
          borderTop: '1px solid var(--hairline)',
        }}
      >
        Counted separately, never binding or rewarded; shared networks share one vote and VPNs can bypass the limit. No
        raw IP is stored — only a per-ballot keyed hash whose salt is destroyed when the ballot closes.
      </p>
    </section>
  );
}
