'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, RefreshCw, ShieldCheck, UserX } from 'lucide-react';

export interface AlphaTesterRecord {
  id: string;
  user_id: string;
  username: string;
  wallet_address: string | null;
  status: 'pending' | 'approved' | 'revoked';
  approved_at: string | null;
  revoked_at: string | null;
  attested_at: string | null;
  pass_tx_hash: string | null;
  notes: string;
  created_at: string;
}

function shortenHex(value: string | null | undefined): string {
  if (!value) return '—';
  if (value.length <= 16) return value;
  return `${value.slice(0, 8)}…${value.slice(-6)}`;
}

function statusPillStyle(status: AlphaTesterRecord['status']): React.CSSProperties {
  if (status === 'approved') {
    return {
      background: 'var(--for-soft)',
      color: 'var(--for)',
      border: '1px solid var(--for)',
    };
  }
  if (status === 'revoked') {
    return {
      background: 'var(--against-soft)',
      color: 'var(--against)',
      border: '1px solid var(--against)',
    };
  }
  return {
    background: 'var(--accent-soft)',
    color: 'var(--ink)',
    border: '1px solid var(--accent)',
  };
}

export function AlphaTesterAdmin() {
  const [testers, setTesters] = useState<AlphaTesterRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);
  const [manualUserId, setManualUserId] = useState('');
  const [manualNotes, setManualNotes] = useState('');

  const loadTesters = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/dao/testers?scope=all', {
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) {
        const payload = (await res.json().catch(() => ({}))) as { message?: string };
        setError(payload.message ?? 'Could not load alpha tester list.');
        return;
      }
      const data = (await res.json()) as { testers?: AlphaTesterRecord[] };
      setTesters(data.testers ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load testers.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTesters();
  }, [loadTesters]);

  const updateStatus = async (
    userId: string,
    action: 'approve' | 'revoke',
    notes?: string,
  ) => {
    setBusyUserId(userId);
    setError(null);
    try {
      const res = await fetch('/api/dao/testers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(10_000),
        body: JSON.stringify({ action, userId, notes }),
      });
      if (!res.ok) {
        const payload = (await res.json().catch(() => ({}))) as { message?: string };
        setError(payload.message ?? 'Could not update tester status.');
        return;
      }
      await loadTesters();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setBusyUserId(null);
    }
  };

  const handleManualApprove = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = manualUserId.trim();
    if (!trimmed) return;
    await updateStatus(trimmed, 'approve', manualNotes.trim() || undefined);
    setManualUserId('');
    setManualNotes('');
  };

  return (
    <section
      data-testid="alpha-tester-admin"
      style={{
        background: 'var(--surface)',
        border: '1px solid var(--border)',
        borderRadius: 'var(--r-md)',
        padding: '20px',
        boxShadow: 'var(--shadow-sm)',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          marginBottom: '14px',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <ShieldCheck size={18} color="var(--primary-deep)" />
          <h2 style={{ margin: 0, fontSize: '1.15rem', color: 'var(--ink)' }}>
            Steward Alpha Tester Approvals
          </h2>
        </div>
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => void loadTesters()}
          disabled={loading}
        >
          <RefreshCw size={14} />
          Refresh
        </button>
      </div>

      <p style={{ margin: '0 0 14px', fontSize: '0.86rem', color: 'var(--muted)' }}>
        Approve verified human testers for one HumanPass. Re-approving a revoked tester clears
        prior attestation state so they can mint a replacement pass after on-chain revoke.
      </p>

      <form
        onSubmit={(e) => void handleManualApprove(e)}
        style={{
          display: 'flex',
          gap: '8px',
          flexWrap: 'wrap',
          marginBottom: '16px',
          padding: '12px',
          background: 'var(--surface-2)',
          borderRadius: 'var(--r-sm)',
          border: '1px solid var(--border)',
        }}
      >
        <input
          type="text"
          value={manualUserId}
          onChange={(e) => setManualUserId(e.target.value)}
          placeholder="User UUID to approve directly"
          aria-label="User UUID"
          className="mono"
          style={{
            flex: '2 1 240px',
            padding: '8px 12px',
            borderRadius: 'var(--r-sm)',
            border: '1px solid var(--border-2)',
            background: 'var(--surface)',
            color: 'var(--ink)',
            fontSize: '0.84rem',
          }}
        />
        <input
          type="text"
          value={manualNotes}
          onChange={(e) => setManualNotes(e.target.value)}
          placeholder="Verification note (optional)"
          aria-label="Verification note"
          style={{
            flex: '2 1 180px',
            padding: '8px 12px',
            borderRadius: 'var(--r-sm)',
            border: '1px solid var(--border-2)',
            background: 'var(--surface)',
            color: 'var(--ink)',
            fontSize: '0.84rem',
          }}
        />
        <button
          type="submit"
          className="btn btn-primary btn-sm"
          disabled={!manualUserId.trim() || busyUserId !== null}
        >
          <CheckCircle2 size={14} />
          Approve User
        </button>
      </form>

      {error && (
        <div
          role="alert"
          style={{
            marginBottom: '12px',
            padding: '10px 12px',
            borderRadius: 'var(--r-sm)',
            background: 'var(--against-soft)',
            color: 'var(--against)',
            fontSize: '0.85rem',
            fontWeight: 600,
          }}
        >
          {error}
        </div>
      )}

      {loading ? (
        <p style={{ color: 'var(--muted)', fontSize: '0.88rem' }}>Loading tester queue…</p>
      ) : testers.length === 0 ? (
        <p style={{ color: 'var(--muted)', fontSize: '0.88rem', margin: 0 }}>
          No alpha tester requests yet.
        </p>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          {testers.map((tester) => (
            <div
              key={tester.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px',
                flexWrap: 'wrap',
                padding: '12px',
                borderRadius: 'var(--r-sm)',
                border: '1px solid var(--border)',
                background: 'var(--surface-2)',
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <strong style={{ color: 'var(--ink)', fontSize: '0.9rem' }}>
                    {tester.username}
                  </strong>
                  <span
                    style={{
                      ...statusPillStyle(tester.status),
                      padding: '2px 9px',
                      borderRadius: 'var(--r-pill)',
                      fontSize: '0.74rem',
                      fontWeight: 700,
                      textTransform: 'uppercase',
                    }}
                  >
                    {tester.status}
                  </span>
                  {tester.attested_at && (
                    <span
                      style={{
                        background: 'var(--primary-soft)',
                        color: 'var(--primary-deep)',
                        padding: '2px 8px',
                        borderRadius: 'var(--r-pill)',
                        fontSize: '0.74rem',
                        fontWeight: 650,
                      }}
                    >
                      Attested
                    </span>
                  )}
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--muted)' }} className="mono">
                  UID: {shortenHex(tester.user_id)} · Wallet: {shortenHex(tester.wallet_address)}
                </div>
                {tester.notes && (
                  <div style={{ fontSize: '0.82rem', color: 'var(--ink-soft)' }}>
                    {tester.notes}
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', gap: '8px' }}>
                {tester.status !== 'approved' && (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={busyUserId === tester.user_id}
                    onClick={() => void updateStatus(tester.user_id, 'approve')}
                  >
                    <CheckCircle2 size={14} />
                    {tester.status === 'revoked' ? 'Re-approve' : 'Approve'}
                  </button>
                )}
                {tester.status !== 'revoked' && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    disabled={busyUserId === tester.user_id}
                    onClick={() => void updateStatus(tester.user_id, 'revoke')}
                  >
                    <UserX size={14} />
                    Revoke
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
