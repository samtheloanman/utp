'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  KeyRound,
  Landmark,
  ShieldAlert,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import type { Address, Hex } from 'viem';
import {
  useAccount,
  useConnect,
  useReadContract,
  useSwitchChain,
  useWriteContract,
} from 'wagmi';
import { HUMAN_PASS_ABI } from '@/lib/dao/humanPassAttestation';
import { AlphaTesterAdmin } from './AlphaTesterAdmin';

export interface HumanPassEnrolProps {
  humanPassAddress: Address | null;
  chainId: number;
  networkLabel: string;
}

interface ApprovalState {
  status: 'pending' | 'approved' | 'revoked';
  wallet_address: string | null;
  attested_at: string | null;
  pass_tx_hash: string | null;
  notes?: string;
}

interface AttestationPayload {
  to: Address;
  nullifierHash: Hex;
  deadline: string;
  nonce: string;
  signature: Hex;
  humanPassAddress: Address;
  chainId: number;
}

function shortenHex(value: string | null | undefined): string {
  if (!value) return '—';
  if (value.length <= 16) return value;
  return `${value.slice(0, 8)}…${value.slice(-6)}`;
}

function DisclosureBanner() {
  return (
    <section
      data-testid="alpha-disclosures"
      style={{
        background: 'var(--accent-soft)',
        border: '1px solid var(--accent)',
        borderRadius: 'var(--r-md)',
        padding: '16px 18px',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--ink)' }}>
        <AlertTriangle size={18} color="var(--accent)" />
        <strong style={{ fontSize: '0.94rem' }}>
          Alpha Enrolment Disclosures (Read Before Minting)
        </strong>
      </div>
      <ul
        style={{
          margin: 0,
          paddingLeft: '20px',
          color: 'var(--ink-soft)',
          fontSize: '0.87rem',
          lineHeight: 1.5,
          display: 'flex',
          flexDirection: 'column',
          gap: '6px',
        }}
      >
        <li>
          <strong>Manual human check, not cryptographic proof of personhood:</strong> Alpha
          approval is granted manually by UTP stewards so each approved account receives at most
          one HumanPass. Cryptographic passport proofs come in Phase 3 before mainnet.
        </li>
        <li>
          <strong>Public on-chain votes, not a secret ballot:</strong> Binding DAO votes cast with
          your HumanPass are permanently public on-chain and tied to your wallet address.
        </li>
      </ul>
    </section>
  );
}

function ApprovalBadge({ status }: { status: ApprovalState['status'] | 'unrequested' }) {
  const styles: Record<string, { label: string; bg: string; fg: string; border: string }> = {
    approved: {
      label: 'Approved Alpha Tester',
      bg: 'var(--for-soft)',
      fg: 'var(--for)',
      border: 'var(--for)',
    },
    pending: {
      label: 'Pending Steward Review',
      bg: 'var(--accent-soft)',
      fg: 'var(--ink)',
      border: 'var(--accent)',
    },
    revoked: {
      label: 'Revoked (Steward Re-Approval Required)',
      bg: 'var(--against-soft)',
      fg: 'var(--against)',
      border: 'var(--against)',
    },
    unrequested: {
      label: 'Not Yet Requested',
      bg: 'var(--unsure-soft)',
      fg: 'var(--ink-soft)',
      border: 'var(--border-2)',
    },
  };
  const cfg = styles[status];
  return (
    <span
      data-testid="approval-status-badge"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '6px',
        padding: '4px 12px',
        borderRadius: 'var(--r-pill)',
        background: cfg.bg,
        color: cfg.fg,
        border: `1px solid ${cfg.border}`,
        fontSize: '0.78rem',
        fontWeight: 700,
      }}
    >
      {cfg.label}
    </span>
  );
}

export function HumanPassEnrol({
  humanPassAddress,
  chainId,
  networkLabel,
}: HumanPassEnrolProps) {
  const { address, isConnected, chainId: walletChainId } = useAccount();
  const { connectors, connect, isPending: isConnecting } = useConnect();
  const { switchChain, isPending: isSwitchingChain } = useSwitchChain();
  const {
    writeContract,
    data: mintTxHash,
    error: writeError,
    isPending: isWriting,
  } = useWriteContract();

  const [authState, setAuthState] = useState<'loading' | 'signed_out' | 'ready' | 'error'>(
    'loading',
  );
  const [approval, setApproval] = useState<ApprovalState | null>(null);
  const [isModerator, setIsModerator] = useState(false);
  const [requestNote, setRequestNote] = useState('');
  const [submittingRequest, setSubmittingRequest] = useState(false);
  const [attesting, setAttesting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  // Issued once by the server, so keep it: a cancelled wallet prompt must be retryable.
  const [attestation, setAttestation] = useState<AttestationPayload | null>(null);
  const [recordedTx, setRecordedTx] = useState<string | null>(null);

  const { data: rawPassId } = useReadContract({
    address: humanPassAddress ?? undefined,
    abi: HUMAN_PASS_ABI,
    functionName: 'passOfHolder',
    args: address ? [address] : undefined,
    chainId,
    query: { enabled: Boolean(humanPassAddress && isConnected && address) },
  });

  const heldPassId = typeof rawPassId === 'bigint' ? rawPassId : BigInt(0);
  const hasOnChainPass = heldPassId > BigInt(0);
  const isWrongChain =
    isConnected && walletChainId !== undefined && walletChainId !== chainId;

  const loadStatus = useCallback(async () => {
    setActionError(null);
    try {
      const res = await fetch('/api/dao/testers', { signal: AbortSignal.timeout(10_000) });
      if (res.status === 401) {
        setAuthState('signed_out');
        return;
      }
      if (!res.ok) {
        setAuthState('error');
        return;
      }
      const data = (await res.json()) as {
        isModerator?: boolean;
        approval?: ApprovalState | null;
      };
      setIsModerator(Boolean(data.isModerator));
      setApproval(data.approval ?? null);
      setAuthState('ready');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to reach enrolment service.');
      setAuthState('error');
    }
  }, []);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  useEffect(() => {
    if (!mintTxHash || mintTxHash === recordedTx) return;
    setRecordedTx(mintTxHash);
    void fetch('/api/dao/testers', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(10_000),
      body: JSON.stringify({ passTxHash: mintTxHash }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { approval?: ApprovalState } | null) => {
        if (data?.approval) setApproval(data.approval);
      })
      .catch((err) => {
        console.error('Failed to persist HumanPass mint tx hash', err);
      });
  }, [mintTxHash, recordedTx]);

  async function handleRequestAccess(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmittingRequest(true);
    setActionError(null);
    try {
      const res = await fetch('/api/dao/testers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(10_000),
        body: JSON.stringify({
          action: 'request',
          walletAddress: address ?? undefined,
          notes: requestNote.trim(),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        approval?: ApprovalState;
        message?: string;
      };
      if (!res.ok) {
        setActionError(data.message ?? 'Could not submit alpha access request.');
        return;
      }
      if (data.approval) setApproval(data.approval);
      setRequestNote('');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Request failed.');
    } finally {
      setSubmittingRequest(false);
    }
  }

  function submitMint(issued: AttestationPayload) {
    if (address?.toLowerCase() !== issued.to.toLowerCase()) {
      setActionError(`Reconnect ${shortenHex(issued.to)}, the wallet this pass was approved for.`);
      return;
    }
    if (Number(issued.deadline) * 1000 <= Date.now()) {
      setActionError('This approval expired. Ask a steward to revoke and re-approve your access.');
      return;
    }
    writeContract({
      address: issued.humanPassAddress,
      abi: HUMAN_PASS_ABI,
      functionName: 'mint',
      args: [issued.to, issued.nullifierHash, BigInt(issued.deadline), issued.signature],
      chainId: issued.chainId,
    });
  }

  async function handleAttestAndMint() {
    if (!address || !humanPassAddress) return;
    setActionError(null);
    if (attestation) {
      submitMint(attestation);
      return;
    }
    setAttesting(true);
    try {
      const res = await fetch('/api/dao/attest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(12_000),
        body: JSON.stringify({ walletAddress: address }),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<AttestationPayload> & {
        message?: string;
      };
      if (!res.ok) {
        setActionError(data.message ?? 'Attestation request was refused.');
        return;
      }
      if (!data.to || !data.nullifierHash || !data.deadline || !data.signature) {
        setActionError('Incomplete attestation payload returned by server.');
        return;
      }
      const issued = data as AttestationPayload;
      setAttestation(issued);
      submitMint(issued);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Attestation request failed.');
    } finally {
      setAttesting(false);
    }
  }

  function handleConnectWallet() {
    const primary = connectors[0];
    if (primary) connect({ connector: primary });
  }

  const canMint =
    Boolean(humanPassAddress) &&
    approval?.status === 'approved' &&
    approval.attested_at === null &&
    isConnected &&
    Boolean(address) &&
    !isWrongChain &&
    !hasOnChainPass &&
    !attesting &&
    !isWriting;

  return (
    <div style={{ minHeight: '100vh', background: 'var(--bg)', color: 'var(--ink)' }}>
      <header className="topbar">
        <div className="topbar-inner">
          <Link href="/governance" className="btn btn-ghost btn-sm">
            <ArrowLeft size={15} />
            Governance
          </Link>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '5px 12px',
              borderRadius: 'var(--r-pill)',
              background: 'var(--primary-soft)',
              color: 'var(--primary-deep)',
              border: '1px solid var(--border-2)',
              fontSize: '0.78rem',
              fontWeight: 700,
            }}
          >
            <Landmark size={14} />
            {networkLabel}
          </span>
          <div className="topbar-actions">
            {!isConnected ? (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={handleConnectWallet}
                disabled={isConnecting || connectors.length === 0}
              >
                <Wallet size={14} />
                {isConnecting ? 'Connecting…' : 'Connect Wallet'}
              </button>
            ) : (
              <span
                className="mono"
                style={{
                  fontSize: '0.8rem',
                  padding: '6px 12px',
                  borderRadius: 'var(--r-pill)',
                  background: 'var(--surface-2)',
                  border: '1px solid var(--border)',
                  color: 'var(--ink-soft)',
                }}
              >
                {shortenHex(address)}
              </span>
            )}
          </div>
        </div>
      </header>

      <main
        style={{
          maxWidth: '860px',
          margin: '0 auto',
          padding: '28px 24px 80px',
          display: 'flex',
          flexDirection: 'column',
          gap: '20px',
        }}
      >
        <div>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              fontSize: '0.74rem',
              fontWeight: 700,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              color: 'var(--primary-deep)',
              marginBottom: '6px',
            }}
          >
            <KeyRound size={14} />
            Binding On-Chain Governance · One Person, One Vote
          </span>
          <h1 style={{ margin: '0 0 8px', fontSize: '2rem', color: 'var(--ink)' }}>
            HumanPass Alpha Enrolment
          </h1>
          <p style={{ margin: 0, color: 'var(--muted)', fontSize: '0.94rem', lineHeight: 1.55 }}>
            A HumanPass is a non-transferable ERC-721 voting pass that gives each approved alpha
            tester exactly one binding vote in Uniting The People DAO governance.
          </p>
        </div>

        <DisclosureBanner />

        {!humanPassAddress && (
          <section
            data-testid="contracts-unconfigured-notice"
            style={{
              background: 'var(--surface)',
              border: '1px solid var(--border-2)',
              borderRadius: 'var(--r-md)',
              padding: '16px 18px',
              display: 'flex',
              alignItems: 'flex-start',
              gap: '12px',
            }}
          >
            <ShieldAlert size={20} color="var(--primary-deep)" style={{ flexShrink: 0 }} />
            <div>
              <strong style={{ display: 'block', color: 'var(--ink)', marginBottom: '4px' }}>
                Gated · Contracts awaiting Step E testnet deploy
              </strong>
              <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--muted)' }}>
                You can request and receive alpha tester approval now. On-chain HumanPass minting
                unlocks as soon as `NEXT_PUBLIC_HUMANPASS_ADDRESS` is configured on Rootstock
                Testnet.
              </p>
            </div>
          </section>
        )}

        <section
          style={{
            background: 'var(--surface)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--r-md)',
            padding: '22px',
            boxShadow: 'var(--shadow-sm)',
            display: 'flex',
            flexDirection: 'column',
            gap: '16px',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              flexWrap: 'wrap',
            }}
          >
            <h2 style={{ margin: 0, fontSize: '1.2rem', color: 'var(--ink)' }}>
              1. Account &amp; Approval Status
            </h2>
            {authState === 'ready' && (
              <ApprovalBadge status={approval?.status ?? 'unrequested'} />
            )}
          </div>

          {authState === 'loading' && (
            <p style={{ margin: 0, color: 'var(--muted)' }}>Checking your enrolment status…</p>
          )}

          {authState === 'signed_out' && (
            <div data-testid="enrol-signin-prompt" style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <p style={{ margin: 0, color: 'var(--ink-soft)', fontSize: '0.9rem' }}>
                Sign in with your civic account to check your alpha tester status or request a
                HumanPass.
              </p>
              <div>
                <Link href="/login?redirect=/enrol" className="btn btn-primary btn-sm">
                  Sign in to Continue
                </Link>
              </div>
            </div>
          )}

          {authState === 'error' && (
            <div role="alert" style={{ color: 'var(--against)', fontSize: '0.88rem', fontWeight: 600 }}>
              {actionError ?? 'Could not load your enrolment status. Please try again.'}
            </div>
          )}

          {authState === 'ready' && !approval && (
            <form
              onSubmit={(e) => void handleRequestAccess(e)}
              style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}
            >
              <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--ink-soft)' }}>
                Request manual steward review for the closed alpha cohort. One account can receive
                one HumanPass.
              </p>
              <input
                type="text"
                value={requestNote}
                onChange={(e) => setRequestNote(e.target.value)}
                placeholder="Optional note for stewards (e.g. handle or intro)"
                maxLength={500}
                style={{
                  padding: '10px 12px',
                  borderRadius: 'var(--r-sm)',
                  border: '1px solid var(--border-2)',
                  background: 'var(--surface-2)',
                  color: 'var(--ink)',
                  fontSize: '0.88rem',
                }}
              />
              <div>
                <button
                  type="submit"
                  data-testid="request-alpha-button"
                  className="btn btn-primary"
                  disabled={submittingRequest}
                >
                  <ShieldCheck size={16} />
                  {submittingRequest ? 'Submitting Request…' : 'Request Alpha Access'}
                </button>
              </div>
            </form>
          )}

          {authState === 'ready' && approval?.status === 'pending' && (
            <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--ink-soft)' }}>
              Your request is in the steward queue. Once manually approved, return here to connect
              your wallet and mint your HumanPass.
            </p>
          )}

          {authState === 'ready' && approval?.status === 'revoked' && (
            <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--against)' }}>
              Your alpha tester approval was revoked. For wallet recovery, a steward must
              re-approve your account after your previous pass is revoked on-chain.
            </p>
          )}

          {authState === 'ready' && approval?.status === 'approved' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--for)' }}>
                <CheckCircle2 size={18} />
                <span style={{ fontSize: '0.9rem', fontWeight: 650 }}>
                  You are approved to mint one HumanPass on {networkLabel}.
                </span>
              </div>

              {hasOnChainPass ? (
                <div
                  data-testid="active-humanpass-card"
                  style={{
                    padding: '14px',
                    borderRadius: 'var(--r-sm)',
                    background: 'var(--for-soft)',
                    border: '1px solid var(--for)',
                    color: 'var(--ink)',
                    fontSize: '0.88rem',
                  }}
                >
                  <strong>Active HumanPass detected:</strong> Token{' '}
                  <span className="mono">#{heldPassId.toString()}</span> held by{' '}
                  <span className="mono">{shortenHex(address)}</span>.{' '}
                  <Link href="/governance" style={{ color: 'var(--primary-deep)', fontWeight: 700 }}>
                    Go to Governance →
                  </Link>
                </div>
              ) : approval.attested_at ? (
                <div
                  data-testid="already-attested-card"
                  style={{
                    padding: '14px',
                    borderRadius: 'var(--r-sm)',
                    background: 'var(--primary-soft)',
                    border: '1px solid var(--primary)',
                    color: 'var(--ink)',
                    fontSize: '0.86rem',
                  }}
                >
                  An attestation was already issued for wallet{' '}
                  <span className="mono">{shortenHex(approval.wallet_address)}</span>.
                  {(approval.pass_tx_hash || mintTxHash) && (
                    <div className="mono" style={{ marginTop: '6px', fontSize: '0.8rem' }}>
                      Mint tx: {shortenHex(approval.pass_tx_hash ?? mintTxHash)}
                    </div>
                  )}
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  {!isConnected ? (
                    <div>
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={handleConnectWallet}
                        disabled={isConnecting || connectors.length === 0}
                      >
                        <Wallet size={16} />
                        {isConnecting ? 'Connecting Wallet…' : '2. Connect Wallet to Mint'}
                      </button>
                    </div>
                  ) : isWrongChain ? (
                    <div>
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => switchChain({ chainId })}
                        disabled={isSwitchingChain}
                      >
                        Switch to Chain {chainId}
                      </button>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      <div style={{ fontSize: '0.84rem', color: 'var(--muted)' }}>
                        Connected wallet:{' '}
                        <span className="mono" style={{ color: 'var(--ink)' }}>
                          {address}
                        </span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          data-testid="mint-humanpass-button"
                          className="btn btn-primary"
                          disabled={!canMint}
                          onClick={() => void handleAttestAndMint()}
                        >
                          <KeyRound size={16} />
                          {attesting
                            ? 'Requesting Attestation…'
                            : isWriting
                              ? 'Confirm in Wallet…'
                              : 'Request Attestation & Mint HumanPass'}
                        </button>
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                            fontSize: '0.78rem',
                            color: 'var(--muted)',
                          }}
                        >
                          <Eye size={14} />
                          Public on-chain vote identity
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {(mintTxHash || writeError) && (
                <div
                  style={{
                    padding: '10px 12px',
                    borderRadius: 'var(--r-sm)',
                    background: writeError ? 'var(--against-soft)' : 'var(--for-soft)',
                    color: writeError ? 'var(--against)' : 'var(--for)',
                    fontSize: '0.84rem',
                    fontWeight: 600,
                  }}
                >
                  {writeError
                    ? writeError.message
                    : `HumanPass mint submitted: ${shortenHex(mintTxHash)}`}
                </div>
              )}
            </div>
          )}

          {actionError && authState === 'ready' && (
            <div
              role="alert"
              style={{
                padding: '10px 12px',
                borderRadius: 'var(--r-sm)',
                background: 'var(--against-soft)',
                color: 'var(--against)',
                fontSize: '0.86rem',
                fontWeight: 600,
              }}
            >
              {actionError}
            </div>
          )}
        </section>

        {isModerator && <AlphaTesterAdmin />}
      </main>
    </div>
  );
}
