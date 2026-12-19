'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { useSearchParams } from 'next/navigation';
import styles from './verify.module.css';

interface BallotSummary {
  id: string;
  title: string;
  category: string;
}

interface VerifyResponse {
  ballot: {
    id: string;
    title: string;
    category: string;
    status: string;
    created_at: string;
    closes_at: string | null;
  };
  verification: {
    chainValid: boolean;
    talliesValid: boolean;
    headHash: string | null;
    totalVotes: number;
    verifiedAt: string;
  };
  options: Array<{
    id: string;
    option_key: string;
    option_text: string;
    vote_count: number;
  }>;
  anchor: {
    contractName: string;
    network: string;
    chainId?: number;
    contractAddress: string | null;
    contractExplorerUrl?: string | null;
    ballotIdBytes32?: string;
    status: 'anchored' | 'not_yet_anchored' | 'rpc_error' | 'pending_deployment';
    latestEpoch?: number;
    onChain?: {
      epoch: number;
      billContentHash: string;
      headHash: string;
      tallyHash: string;
      merkleRoot: string;
      voteCount: number;
      anchoredAt: number;
      anchoredAtIso: string;
    } | null;
    matchesCurrentHead?: boolean | null;
    matchesCurrentVoteCount?: boolean | null;
    matchesCurrentTally?: boolean | null;
    ledgerComparison?: 'matches' | 'new_activity_pending' | 'mismatch' | null;
    latestReceipt?: {
      epoch: number;
      txHash: string;
      blockNumber: number | null;
      anchoredAt: string;
      explorerUrl: string;
    } | null;
    rpcError?: string | null;
    pqIntegrity: string;
  };
}

export function VerifyClient() {
  const searchParams = useSearchParams();
  const initialId = searchParams.get('ballotId') ?? '';

  const [ballots, setBallots] = useState<BallotSummary[]>([]);
  const [ballotId, setBallotId] = useState(initialId);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<VerifyResponse | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/ballot/list?limit=30')
      .then((res) => (res.ok ? res.json() : { ballots: [] }))
      .then((data) => {
        if (!active) return;
        const list = Array.isArray(data.ballots) ? data.ballots : [];
        setBallots(list);
      })
      .catch(() => {
        if (active) setBallots([]);
      });
    return () => {
      active = false;
    };
  }, []);

  const runVerification = useCallback(async (idToVerify: string) => {
    const trimmed = idToVerify.trim();
    if (!trimmed) {
      setError('Select a ballot or paste a ballot UUID to verify.');
      setResult(null);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/verify?ballotId=${encodeURIComponent(trimmed)}`);
      const data = await res.json();
      if (!res.ok) {
        const rawErr = typeof data.error === 'string' ? data.error : '';
        const friendlyErr = /ballotid/i.test(rawErr)
          ? 'Please enter a valid ballot ID (UUID) or select a ballot from the list above.'
          : rawErr || 'Verification failed.';
        setError(friendlyErr);
        setResult(null);
        return;
      }
      setResult(data as VerifyResponse);
    } catch {
      setError('Network error while contacting the verification endpoint.');
      setResult(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialId) {
      runVerification(initialId);
    }
  }, [initialId, runVerification]);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    runVerification(ballotId);
  }

  return (
    <section className={styles.panel} aria-label="Ballot verification tool">
      <form onSubmit={handleSubmit} className={styles.form}>
        {ballots.length > 0 && (
          <label className={styles.field}>
            <span className={styles.label}>Choose an active ballot</span>
            <select
              className={styles.select}
              value={ballots.some((b) => b.id === ballotId) ? ballotId : ''}
              onChange={(e) => {
                const next = e.target.value;
                setBallotId(next);
                if (next) runVerification(next);
              }}
            >
              <option value="">— Select a ballot —</option>
              {ballots.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.title} ({b.category})
                </option>
              ))}
            </select>
          </label>
        )}

        <label className={styles.field}>
          <span className={styles.label}>Or paste a ballot UUID</span>
          <div className={styles.inputRow}>
            <input
              type="text"
              className={styles.input}
              placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
              value={ballotId}
              onChange={(e) => setBallotId(e.target.value)}
              aria-label="Ballot UUID"
            />
            <button type="submit" className={styles.button} disabled={loading}>
              {loading ? 'Verifying…' : 'Verify ballot'}
            </button>
          </div>
        </label>
      </form>

      {error && (
        <div role="alert" className={styles.errorBox}>
          {error}
        </div>
      )}

      {result && (
        <div className={styles.results}>
          <div className={styles.resultHeader}>
            <div>
              <span className={styles.sectionTag}>{result.ballot.category}</span>
              <h2 className={styles.ballotTitle}>{result.ballot.title}</h2>
              <p className={styles.metaLine}>
                Ballot ID: <code>{result.ballot.id}</code> · Status:{' '}
                <strong>{result.ballot.status}</strong> · Checked{' '}
                {new Date(result.verification.verifiedAt).toLocaleString()}
              </p>
            </div>
          </div>

          <div className={styles.checksGrid}>
            <div className={styles.checkCard}>
              <span className={styles.checkLabel}>Hash Chain Integrity</span>
              <span
                className={
                  result.verification.chainValid ? styles.badgePass : styles.badgeFail
                }
              >
                {result.verification.chainValid ? 'VERIFIED' : 'MISMATCH'}
              </span>
            </div>

            <div className={styles.checkCard}>
              <span className={styles.checkLabel}>Tally Consistency</span>
              <span
                className={
                  result.verification.talliesValid ? styles.badgePass : styles.badgeFail
                }
              >
                {result.verification.talliesValid ? 'VERIFIED' : 'MISMATCH'}
              </span>
            </div>

            <div className={styles.checkCard}>
              <span className={styles.checkLabel}>Total Verified Votes</span>
              <span className={styles.metricValue}>
                {result.verification.totalVotes.toLocaleString()}
              </span>
            </div>
          </div>

          <div className={styles.hashBlock}>
            <span className={styles.checkLabel}>Chain Head Hash (SHA-256)</span>
            <code className={styles.hashValue}>
              {result.verification.headHash ?? '0x0000… (no votes recorded yet)'}
            </code>
          </div>

          {result.options.length > 0 && (
            <div className={styles.tallyBlock}>
              <h3 className={styles.subHeading}>Verified Option Tallies</h3>
              <ul className={styles.tallyList}>
                {result.options.map((opt) => (
                  <li key={opt.id} className={styles.tallyRow}>
                    <span>{opt.option_text}</span>
                    <strong>{opt.vote_count.toLocaleString()}</strong>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className={styles.anchorBlock}>
            <div className={styles.anchorHeaderRow}>
              <h3 className={styles.subHeading}>Post-Quantum &amp; On-Chain Anchor Status</h3>
              {result.anchor.status === 'anchored' && (
                <span
                  className={
                    result.anchor.ledgerComparison === 'matches'
                      ? styles.badgePass
                      : result.anchor.ledgerComparison === 'mismatch'
                        ? styles.badgeFail
                        : styles.badgeWarn
                  }
                >
                  {result.anchor.ledgerComparison === 'matches'
                    ? `ANCHORED · EPOCH ${result.anchor.latestEpoch} MATCHES LEDGER`
                    : result.anchor.ledgerComparison === 'mismatch'
                      ? `ANCHOR MISMATCH · EPOCH ${result.anchor.latestEpoch} DIVERGED FROM LEDGER`
                      : `ANCHORED · EPOCH ${result.anchor.latestEpoch} (NEW ACTIVITY PENDING NEXT EPOCH)`}
                </span>
              )}
              {result.anchor.status === 'not_yet_anchored' && (
                <span className={styles.badgeWarn}>AWAITING FIRST ANCHOR EPOCH</span>
              )}
              {result.anchor.status === 'rpc_error' && (
                <span className={styles.badgeFail}>RPC READ UNAVAILABLE</span>
              )}
            </div>

            <p className={styles.anchorDetail}>
              <strong>Contract:</strong> {result.anchor.contractName} on {result.anchor.network}
              {result.anchor.contractAddress && result.anchor.contractExplorerUrl && (
                <>
                  {' · '}
                  <a
                    href={result.anchor.contractExplorerUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={styles.explorerLink}
                  >
                    <code>{result.anchor.contractAddress}</code>
                  </a>
                </>
              )}
            </p>

            {result.anchor.status === 'anchored' && result.anchor.onChain && (
              <div className={styles.anchorHashes}>
                <p className={styles.anchorDetail}>
                  <strong>Latest On-Chain Epoch:</strong> #{result.anchor.onChain.epoch} ·{' '}
                  <strong>Anchored Votes:</strong>{' '}
                  {result.anchor.onChain.voteCount.toLocaleString()} ·{' '}
                  <strong>Anchored At:</strong>{' '}
                  {new Date(result.anchor.onChain.anchoredAtIso).toLocaleString()}
                </p>
                <p className={styles.anchorDetail}>
                  <strong>On-Chain Head Hash:</strong>{' '}
                  <code>{result.anchor.onChain.headHash}</code>
                </p>
                <p className={styles.anchorDetail}>
                  <strong>On-Chain Tally Hash:</strong>{' '}
                  <code>{result.anchor.onChain.tallyHash}</code>
                </p>
                <p className={styles.anchorDetail}>
                  <strong>On-Chain Merkle Root:</strong>{' '}
                  <code>{result.anchor.onChain.merkleRoot}</code>
                </p>
                {result.anchor.latestReceipt && (
                  <p className={styles.anchorDetail}>
                    <strong>
                      {result.anchor.latestReceipt.epoch === result.anchor.onChain.epoch
                        ? 'Anchor Tx:'
                        : `Latest DB Receipt (Epoch #${result.anchor.latestReceipt.epoch}):`}
                    </strong>{' '}
                    <a
                      href={result.anchor.latestReceipt.explorerUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={styles.explorerLink}
                    >
                      <code>{result.anchor.latestReceipt.txHash}</code>
                    </a>
                    {result.anchor.latestReceipt.blockNumber !== null && (
                      <> (block #{result.anchor.latestReceipt.blockNumber.toLocaleString()})</>
                    )}
                  </p>
                )}
              </div>
            )}

            {result.anchor.status === 'not_yet_anchored' && (
              <p className={styles.anchorDetail}>
                <strong>Status:</strong> Live on-chain check completed — no epoch anchored yet for
                this ballot (daily anchor cron runs at 10:00 UTC).
              </p>
            )}

            {result.anchor.status === 'rpc_error' && (
              <p className={styles.anchorDetail}>
                <strong>Status:</strong> Could not query Rootstock Testnet RPC right now. Off-chain
                hash chain and tally checks above remain verified.
              </p>
            )}

            {result.anchor.status === 'pending_deployment' && (
              <p className={styles.anchorDetail}>
                <strong>Status:</strong> Contract ready — pending Chain 31 deployment &amp; cron
                activation.
              </p>
            )}

            <p className={styles.anchorDetail}>{result.anchor.pqIntegrity}</p>
          </div>
        </div>
      )}
    </section>
  );
}
