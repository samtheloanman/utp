'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { AnonymousOpinionBox, VoteSurfaceBadge } from '@/components/ballot/AnonymousOpinionBox';
import { useRouter } from 'next/navigation';
import { TopBar, fmt, type Ballot } from '@/components/ui/Shared';
import { Icon } from '@/components/ui/icons';
import { SignInModal } from '@/components/auth/SignInModal';
import { useBallotVoting } from '@/lib/useBallotVoting';
import type { Cohort } from '@/lib/pendingVote';
import { Comments } from '@/components/issue/Comments';
import { CommunityIssueDetail } from '@/components/issue/CommunityIssueDetail';
import { ShareButton } from '@/components/share/ShareButton';
import { IssueAnalysisPanel } from '@/components/issue/IssueAnalysisPanel';
import { CivicChatPanel } from '@/components/chat/CivicChatPanel';
import { buildFallbackBallotAnalysis } from '@/lib/civic/issueAnalysis';

const COHORT_LABEL: Record<Cohort, string> = {
  global: 'Global',
  in_country: 'In-Country',
  displaced_diaspora: 'Displaced / Diaspora',
};

/** Full page for one live priority ballot: every option, tallies by perspective, and voting. */
export function BallotDetail({ id }: { id: string }) {
  const router = useRouter();
  const [ballot, setBallot] = useState<Ballot | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'missing' | 'error'>('loading');
  const [cohort, setCohort] = useState<Cohort>('global');

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/ballot/list?id=${encodeURIComponent(id)}`);
      if (!res.ok) {
        setState('error');
        return;
      }
      const found: Ballot | undefined = (await res.json()).ballots?.[0];
      setBallot(found ?? null);
      setState(found ? 'ready' : 'missing');
    } catch {
      setState('error');
    }
  }, [id]);

  const { userVotes, voteError, vote, signInOpen, closeSignIn } = useBallotVoting(load);

  useEffect(() => {
    void load();
  }, [load]);

  const myVote = userVotes[id];
  const cohortTotal = ballot?.cohort_totals[cohort] ?? 0;
  const total = ballot ? ballot.options.reduce((sum, o) => sum + o.vote_count, 0) : 0;

  // Not a priority ballot: it may be a citizen-submitted issue with the same kind of id.
  if (state === 'missing') return <CommunityIssueDetail id={id} />;

  return (
    <div className="app">
      <TopBar onHome={() => router.push('/')} />
      <main className="ballot-detail">
        <Link href="/" className="backlink"><Icon name="arrowLeft" size={16} stroke={2} /> All topics</Link>

        {state === 'loading' && <p>Loading…</p>}
        {state === 'error' && <p role="alert" className="vote-error">This topic could not be loaded. Try again.</p>}

        {ballot && (
          <>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
              <div>
                <div style={{ marginBottom: 8 }}>
                  <VoteSurfaceBadge surface="opinion" />
                </div>
                <h1 style={{ margin: 0 }}>{ballot.title}</h1>
              </div>
              <ShareButton issueId={ballot.id} title={ballot.title} />
            </div>
            {ballot.description && <p className="lede">{ballot.description}</p>}

            <div className="cohort-selector" style={{ marginTop: 20 }}>
              <label>
                <Icon name="users" size={13} stroke={1.9} /> Perspective:
                <select value={cohort} onChange={(e) => setCohort(e.target.value as Cohort)}>
                  {(Object.keys(COHORT_LABEL) as Cohort[]).map((c) => (
                    <option key={c} value={c}>{COHORT_LABEL[c]}</option>
                  ))}
                </select>
              </label>
              <span>{fmt(cohortTotal)} of {fmt(total)} votes in this perspective</span>
            </div>

            {voteError && <p role="alert" className="vote-error">{voteError}</p>}
            {myVote && !voteError && <p role="status" className="vote-ok">Your vote is recorded. Pick another option to change it.</p>}

            <div className="ballot-options">
              {ballot.options.map((option) => {
                const count = option.cohort_counts?.[cohort] ?? 0;
                const share = cohortTotal > 0 ? Math.round((count / cohortTotal) * 100) : 0;
                const selected = myVote?.optionId === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={selected}
                    className={`ballot-opt ${selected ? 'selected' : ''}`}
                    onClick={() => vote(ballot.id, option.id, cohort)}
                  >
                    <span className="opt-fill" style={{ width: share + '%' }} aria-hidden="true" />
                    <span className="opt-text">{option.option_text}</span>
                    <span className="opt-count">{share}% · {fmt(count)}</span>
                  </button>
                );
              })}
            </div>

            <AnonymousOpinionBox
              ballotKey={ballot.id}
              options={ballot.options.map((o) => ({ key: o.option_key, label: o.option_text }))}
              isClosed={Boolean(ballot.closes_at && new Date(ballot.closes_at).getTime() <= Date.now())}
            />

            {ballot.closes_at && (
              <p className="deadline"><Icon name="clock" size={13} stroke={1.9} /> Closes {new Date(ballot.closes_at).toLocaleDateString()}</p>
            )}

            <div style={{ marginTop: 20 }}>
              <IssueAnalysisPanel
                issueId={ballot.id}
                title={ballot.title}
                description={ballot.description}
                initialAnalysis={ballot.ai_analysis ?? buildFallbackBallotAnalysis(ballot.title, ballot.description)}
              />
            </div>

            <CivicChatPanel
              context={{
                issueId: ballot.id,
                title: ballot.title,
                summary: ballot.ai_analysis?.summary ?? ballot.description ?? undefined,
                sources: ballot.ai_analysis?.sources?.map((s) => ({ name: s.name, url: s.url })),
              }}
            />

            <Comments proposalId={ballot.id} />
          </>
        )}
      </main>
      <SignInModal open={signInOpen} onClose={closeSignIn} />
    </div>
  );
}
