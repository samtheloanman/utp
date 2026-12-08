'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { TopBar } from '@/components/ui/Shared';
import { Icon } from '@/components/ui/icons';
import { SignInModal } from '@/components/auth/SignInModal';
import { Comments } from '@/components/issue/Comments';
import { UpvoteButton, useUpvotes, type CommunityIssue } from '@/components/issue/CommunityFeed';

function safeHttpUrl(raw: string | null): string | null {
  if (!raw) return null;
  try {
    const u = new URL(raw);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.toString() : null;
  } catch {
    return null;
  }
}

/** Full page for one citizen-submitted issue: upvote, source link and discussion. */
export function CommunityIssueDetail({ id }: { id: string }) {
  const router = useRouter();
  const [issue, setIssue] = useState<CommunityIssue | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'missing'>('loading');
  const { mine, counts, toggle, error, signInOpen, closeSignIn } = useUpvotes();

  useEffect(() => {
    let active = true;
    fetch(`/api/propose?id=${encodeURIComponent(id)}`)
      .then((res) => (res.ok ? res.json() : { proposals: [] }))
      .then((data) => {
        if (!active) return;
        const found: CommunityIssue | undefined = data.proposals?.[0];
        setIssue(found ?? null);
        setState(found ? 'ready' : 'missing');
      })
      .catch(() => {
        if (active) setState('missing');
      });
    return () => {
      active = false;
    };
  }, [id]);

  const source = safeHttpUrl(issue?.source_url ?? null);

  return (
    <div className="app">
      <TopBar onHome={() => router.push('/')} />
      <main className="ballot-detail">
        <Link href="/" className="backlink"><Icon name="arrowLeft" size={16} stroke={2} /> All topics</Link>
        {state === 'loading' && <p>Loading…</p>}
        {state === 'missing' && <p>This issue was not found.</p>}
        {issue && (
          <>
            <div className="issue-head">
              {issue.status === 'active' && (
                <UpvoteButton count={counts[issue.id] ?? issue.upvote_count} active={Boolean(mine[issue.id])} onClick={() => toggle(issue.id)} />
              )}
              <h1>{issue.title}</h1>
            </div>
            {issue.status === 'draft' && <p role="status" className="vote-ok">This issue is waiting for review. Only you can see it until it is approved.</p>}
            {error && <p role="alert" className="vote-error">{error}</p>}
            {issue.description && <p className="lede">{issue.description}</p>}
            {source && (
              <p><a href={source} target="_blank" rel="noopener noreferrer nofollow" className="issue-source">Source <Icon name="arrowRight" size={13} stroke={2} /></a></p>
            )}
            {issue.status === 'active' && <Comments proposalId={issue.id} />}
          </>
        )}
      </main>
      <SignInModal open={signInOpen} onClose={closeSignIn} title="Sign in to upvote" note="Sign in, then upvote the issues that matter to you." />
    </div>
  );
}
