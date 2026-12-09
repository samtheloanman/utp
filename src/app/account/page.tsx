'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useAccount, useConnect, useSignMessage } from 'wagmi';
import { createClient } from '@/lib/supabaseAuth/client';
import { linkWallet } from '@/lib/wallet/linkFlow';
import { resolveLinkChainId } from '@/lib/wallet/walletLink';
import styles from './account.module.css';

interface WalletLink {
  address: string;
  chain_id: number;
}

interface UserProfile {
  username: string | null;
  identity_level: number | null;
}

interface VoteReceipt {
  ballot_id: string;
  current_option_id: string;
  current_cohort: string;
  last_event_seq: number;
  voter_commitment: string | null;
  updated_at: string;
  ballotTitle?: string;
  optionLabel?: string;
}

interface ProposedIssue {
  id: string;
  title: string;
  category: string;
  status: string;
  created_at: string;
}

const USERNAME_RE = /^[a-zA-Z0-9_-]{3,32}$/;

function identityLevelLabel(level: number): string {
  if (level >= 3) return 'Level 3 · Verified Pass';
  if (level === 2) return 'Level 2 · Wallet Linked';
  return 'Level 1 · Signed In';
}

function formatCommitment(raw: string | null): string {
  if (!raw) return '—';
  const cleaned = raw.startsWith('\\x') ? raw.slice(2) : raw;
  return cleaned.length > 12 ? `${cleaned.slice(0, 12)}…` : cleaned;
}

export default function AccountPage() {
  const { address, isConnected } = useAccount();
  const { connect, connectors, isPending: connecting } = useConnect();
  const { signMessageAsync } = useSignMessage();

  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [usernameInput, setUsernameInput] = useState('');
  const [savingUsername, setSavingUsername] = useState(false);
  const [usernameNote, setUsernameNote] = useState<{ ok: boolean; text: string } | null>(null);

  const [links, setLinks] = useState<WalletLink[]>([]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  const [votes, setVotes] = useState<VoteReceipt[]>([]);
  const [votesError, setVotesError] = useState<string | null>(null);
  const [proposals, setProposals] = useState<ProposedIssue[]>([]);
  const [proposalsError, setProposalsError] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);

  const loadLinks = useCallback(async () => {
    const { data } = await createClient()
      .from('wallet_links')
      .select('address,chain_id')
      .eq('status', 'active');
    setLinks((data as WalletLink[] | null) ?? []);
  }, []);

  const loadAccountData = useCallback(async (uid: string) => {
    const supabase = createClient();

    try {
      const [profileRes, voteRes, propRes] = await Promise.all([
        supabase.from('user_profiles').select('username,identity_level').eq('id', uid).maybeSingle?.(),
        supabase
          .from('vote_voter_links')
          .select('ballot_id,current_option_id,current_cohort,last_event_seq,voter_commitment,updated_at')
          .eq('user_id', uid)
          .order?.('updated_at', { ascending: false }),
        supabase
          .from('civic_proposals')
          .select('id,title,category,status,created_at')
          .eq('proposer_id', uid)
          .order?.('created_at', { ascending: false }),
      ]);

      if (profileRes?.data) {
        const p = profileRes.data as UserProfile;
        setProfile(p);
        setUsernameInput(p.username ?? '');
      }

      if (voteRes?.error) {
        setVotesError('Could not load your vote history. Please refresh and try again.');
      } else {
        setVotesError(null);
        const rawVotes = (voteRes?.data as VoteReceipt[] | null) ?? [];

        if (rawVotes.length > 0) {
          const ballotIds = Array.from(new Set(rawVotes.map((v) => v.ballot_id)));
          const optionIds = Array.from(new Set(rawVotes.map((v) => v.current_option_id)));

          const [ballotsRes, optionsRes] = await Promise.all([
            supabase.from('civic_proposals').select('id,title').in?.('id', ballotIds),
            supabase.from('civic_proposal_options').select('id,option_text').in?.('id', optionIds),
          ]);

          const ballotMap = new Map<string, string>(
            ((ballotsRes?.data as Array<{ id: string; title: string }> | null) ?? []).map((b) => [b.id, b.title]),
          );
          const optionMap = new Map<string, string>(
            ((optionsRes?.data as Array<{ id: string; option_text: string }> | null) ?? []).map((o) => [
              o.id,
              o.option_text,
            ]),
          );

          setVotes(
            rawVotes.map((v) => ({
              ...v,
              ballotTitle: ballotMap.get(v.ballot_id),
              optionLabel: optionMap.get(v.current_option_id),
            })),
          );
        } else {
          setVotes([]);
        }
      }

      if (propRes?.error) {
        setProposalsError('Could not load your proposed issues. Please refresh and try again.');
      } else {
        setProposalsError(null);
        setProposals((propRes?.data as ProposedIssue[] | null) ?? []);
      }
    } catch {
      setVotesError('Could not load your vote history. Please refresh and try again.');
      setProposalsError('Could not load your proposed issues. Please refresh and try again.');
    }
  }, []);

  useEffect(() => {
    let active = true;
    createClient()
      .auth.getSession()
      .then(({ data }) => {
        if (!active) return;
        const session = data.session;
        setSignedIn(Boolean(session));
        if (session) {
          const uid = session.user?.id ?? null;
          setUserId(uid);
          setEmail(session.user?.email ?? null);
          void loadLinks();
          if (uid) void loadAccountData(uid);
        }
      })
      .catch(() => {
        if (active) setSignedIn(false);
      });
    return () => {
      active = false;
    };
  }, [loadLinks, loadAccountData]);

  const saveUsername = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId || savingUsername) return;
    const trimmed = usernameInput.trim();
    if (!USERNAME_RE.test(trimmed)) {
      setUsernameNote({
        ok: false,
        text: 'Username must be 3–32 characters (letters, numbers, underscores, or hyphens).',
      });
      return;
    }
    setSavingUsername(true);
    setUsernameNote(null);
    try {
      const { data, error } = await createClient()
        .from('user_profiles')
        .update({ username: trimmed })
        .eq('id', userId)
        .select('username');
      if (error) {
        const msg =
          error.code === '23505'
            ? 'That username is already taken.'
            : error.message || 'Could not update username.';
        setUsernameNote({ ok: false, text: msg });
      } else if (!data || data.length === 0) {
        setUsernameNote({
          ok: false,
          text: 'Profile record not found. Please sign out and sign in again.',
        });
      } else {
        setProfile((prev) => ({
          username: trimmed,
          identity_level: prev?.identity_level ?? (links.length > 0 ? 2 : 1),
        }));
        setUsernameNote({ ok: true, text: 'Username saved.' });
      }
    } catch {
      setUsernameNote({ ok: false, text: 'Could not update username.' });
    } finally {
      setSavingUsername(false);
    }
  };

  const link = async () => {
    if (!address || busy) return;
    setBusy(true);
    setNote(null);
    const r = await linkWallet({
      address,
      chainId: resolveLinkChainId(process.env.NEXT_PUBLIC_CHAIN_ID),
      signMessage: (message) => signMessageAsync({ message }),
    });
    setNote(r.ok ? { ok: true, text: 'Wallet linked to your account.' } : { ok: false, text: r.message });
    if (r.ok) await loadLinks();
    setBusy(false);
  };

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await createClient().auth.signOut?.();
      setSignedIn(false);
      setUserId(null);
      setEmail(null);
      setProfile(null);
      setLinks([]);
      setVotes([]);
      setProposals([]);
    } finally {
      setSigningOut(false);
    }
  };

  const effectiveLevel = Math.max(profile?.identity_level ?? 1, links.length > 0 ? 2 : 1);

  return (
    <main className={styles.shell}>
      <div className={styles.container}>
        <Link href="/" className={styles.backLink}>
          ← Back to ballots
        </Link>

        <header className={styles.header}>
          <div className={styles.titleGroup}>
            <h1 className={styles.title}>Your account</h1>
            {signedIn && email && <p className={styles.email}>{email}</p>}
          </div>

          {signedIn && (
            <div className={styles.headerActions}>
              <span className={styles.levelBadge} data-testid="identity-level-badge">
                {identityLevelLabel(effectiveLevel)}
              </span>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                disabled={signingOut}
                onClick={handleSignOut}
              >
                {signingOut ? 'Signing out…' : 'Sign out'}
              </button>
            </div>
          )}
        </header>

        {signedIn === false && (
          <section className={styles.card}>
            <p className={styles.muted}>
              <Link href="/login?redirect=/account">Sign in</Link> to manage your profile, view vote
              receipts, and link a wallet.
            </p>
          </section>
        )}

        {signedIn && (
          <>
            <section className={styles.card} aria-label="Profile settings">
              <div className={styles.sectionHeader}>
                <h2 className={styles.sectionTitle}>Profile &amp; username</h2>
                {profile?.username && <span className={styles.mono}>@{profile.username}</span>}
              </div>
              <form className={styles.formRow} onSubmit={saveUsername}>
                <label htmlFor="account-username" className="sr-only">
                  Username
                </label>
                <input
                  id="account-username"
                  type="text"
                  className={styles.input}
                  value={usernameInput}
                  onChange={(e) => setUsernameInput(e.target.value)}
                  placeholder="Choose a public username"
                  maxLength={32}
                />
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  disabled={savingUsername || !userId}
                >
                  {savingUsername ? 'Saving…' : 'Save username'}
                </button>
              </form>
              {usernameNote && (
                <p
                  role={usernameNote.ok ? 'status' : 'alert'}
                  className={usernameNote.ok ? styles.statusOk : styles.statusErr}
                >
                  {usernameNote.text}
                </p>
              )}
            </section>

            <section className={styles.card} aria-label="Linked wallets">
              <h2 className={styles.sectionTitle}>Linked wallets</h2>
              {links.length === 0 ? (
                <p className={styles.muted}>No wallet linked yet.</p>
              ) : (
                <ul className={styles.list}>
                  {links.map((l) => (
                    <li key={l.address + l.chain_id} className={styles.listItem}>
                      <code className={styles.mono}>{l.address}</code>
                      <span className={styles.pill}>chain {l.chain_id}</span>
                    </li>
                  ))}
                </ul>
              )}

              <h3 className={styles.sectionTitle} style={{ fontSize: '1rem', marginTop: '0.25rem' }}>
                Link a wallet
              </h3>
              <p className={styles.muted}>
                You sign a message to prove the wallet is yours. It costs nothing and sends no
                transaction.
              </p>
              {!isConnected ? (
                <div>
                  <button
                    type="button"
                    className="btn"
                    disabled={connecting || connectors.length === 0}
                    onClick={() => connect({ connector: connectors[0] })}
                  >
                    Connect wallet
                  </button>
                </div>
              ) : (
                <div className={styles.formRow}>
                  <span className={styles.muted}>
                    Connected: <code className={styles.mono}>{address}</code>
                  </span>
                  <button type="button" className="btn" disabled={busy} onClick={link}>
                    {busy ? 'Waiting for signature…' : 'Link this wallet'}
                  </button>
                </div>
              )}
              {note && (
                <p
                  role={note.ok ? 'status' : 'alert'}
                  className={note.ok ? styles.statusOk : styles.statusErr}
                >
                  {note.text}
                </p>
              )}
            </section>

            <section className={styles.card} aria-label="My votes and receipts">
              <div className={styles.sectionHeader}>
                <h2 className={styles.sectionTitle}>My votes &amp; receipts</h2>
                <span className={styles.muted}>{votes.length} recorded</span>
              </div>
              {votesError ? (
                <p role="alert" className={styles.statusErr}>
                  {votesError}
                </p>
              ) : votes.length === 0 ? (
                <p className={styles.muted}>
                  You haven&apos;t cast any votes yet. <Link href="/">Browse active ballots</Link>.
                </p>
              ) : (
                <ul className={styles.list}>
                  {votes.map((v) => (
                    <li key={v.ballot_id} className={styles.listItem}>
                      <div className={styles.itemMain}>
                        <Link href={`/issue/${v.ballot_id}`} className={styles.itemLink}>
                          {v.ballotTitle ?? `Ballot ${v.ballot_id.slice(0, 8)}`}
                        </Link>
                        <div className={styles.metaRow}>
                          {v.optionLabel && <span>Choice: {v.optionLabel}</span>}
                          <span>Cohort: {v.current_cohort}</span>
                          <span className={styles.mono}>
                            Receipt #{v.last_event_seq} · {formatCommitment(v.voter_commitment)}
                          </span>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className={styles.card} aria-label="My proposed issues">
              <div className={styles.sectionHeader}>
                <h2 className={styles.sectionTitle}>My proposed issues</h2>
                <Link href="/propose" className="btn btn-ghost btn-sm">
                  + Propose issue
                </Link>
              </div>
              {proposalsError ? (
                <p role="alert" className={styles.statusErr}>
                  {proposalsError}
                </p>
              ) : proposals.length === 0 ? (
                <p className={styles.muted}>You haven&apos;t proposed any issues yet.</p>
              ) : (
                <ul className={styles.list}>
                  {proposals.map((p) => (
                    <li key={p.id} className={styles.listItem}>
                      <div className={styles.itemMain}>
                        <Link href={`/issue/${p.id}`} className={styles.itemLink}>
                          {p.title}
                        </Link>
                        <div className={styles.metaRow}>
                          <span>{p.category}</span>
                        </div>
                      </div>
                      <span
                        className={`${styles.pill} ${
                          p.status === 'active'
                            ? styles.pillActive
                            : p.status === 'draft'
                              ? styles.pillDraft
                              : ''
                        }`}
                      >
                        {p.status}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </div>
    </main>
  );
}
