'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/ui/icons';
import { SignInModal } from '@/components/auth/SignInModal';
import { createBrowserSupabaseClient } from '@/lib/supabaseAuth/browser';

export interface CommunityIssue {
  id: string;
  title: string;
  description: string | null;
  category: string | null;
  source_url: string | null;
  status: string;
  created_at: string;
  upvote_count: number;
}

/** Loads which of the listed issues the signed-in visitor has upvoted. Signed out: none. */
async function loadMyUpvotes(): Promise<Record<string, boolean>> {
  const supabase = createBrowserSupabaseClient();
  if (!supabase?.auth || typeof supabase.from !== 'function') return {};
  try {
    const { data: session } = await supabase.auth.getSession();
    if (!session?.session) return {};
    const { data } = await supabase.from('proposal_upvotes').select('proposal_id');
    return Object.fromEntries((data ?? []).map((r: { proposal_id: string }) => [r.proposal_id, true]));
  } catch {
    return {};
  }
}

export function useUpvotes() {
  const [mine, setMine] = useState<Record<string, boolean>>({});
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [signInOpen, setSignInOpen] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    void loadMyUpvotes().then(setMine);
  }, []);

  const toggle = useCallback(async (proposalId: string) => {
    setError('');
    try {
      const res = await fetch('/api/issue/upvote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ proposalId }),
      });
      if (res.status === 401) {
        setSignInOpen(true);
        return;
      }
      if (!res.ok) {
        setError('Your upvote was not saved. Try again.');
        return;
      }
      const data = (await res.json()) as { upvoted: boolean; upvote_count: number };
      setMine((prev) => ({ ...prev, [proposalId]: data.upvoted }));
      setCounts((prev) => ({ ...prev, [proposalId]: data.upvote_count }));
    } catch {
      setError('Your upvote was not saved. Try again.');
    }
  }, []);

  return { mine, counts, toggle, error, signInOpen, closeSignIn: () => setSignInOpen(false) };
}

export function UpvoteButton({ count, active, onClick }: { count: number; active: boolean; onClick: () => void }) {
  return (
    <button type="button" className={'upvote' + (active ? ' active' : '')} aria-pressed={active} aria-label={`Upvote, ${count} so far`} onClick={onClick}>
      <Icon name="up" size={15} stroke={2.4} />
      <span>{count}</span>
    </button>
  );
}

/** Citizen-submitted issues on the home page, sorted by upvotes or by date. */
export function CommunityFeed() {
  const [sort, setSort] = useState<'top' | 'new'>('top');
  const [issues, setIssues] = useState<CommunityIssue[]>([]);
  const [loaded, setLoaded] = useState(false);
  const { mine, counts, toggle, error, signInOpen, closeSignIn } = useUpvotes();

  useEffect(() => {
    let active = true;
    fetch(`/api/propose?sort=${sort}&limit=30`)
      .then((res) => (res.ok ? res.json() : { proposals: [] }))
      .then((data) => {
        if (active) setIssues(data.proposals ?? []);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [sort]);

  return (
    <section className="community-feed" aria-labelledby="community-title">
      <div className="section-head">
        <h2 id="community-title">Community issues</h2>
        <div className="sort-tabs" role="group" aria-label="Sort issues">
          <button type="button" className={'catchip' + (sort === 'top' ? ' active' : '')} aria-pressed={sort === 'top'} onClick={() => setSort('top')}>Top</button>
          <button type="button" className={'catchip' + (sort === 'new' ? ' active' : '')} aria-pressed={sort === 'new'} onClick={() => setSort('new')}>New</button>
        </div>
        <Link href="/propose" className="btn btn-ghost btn-sm" style={{ marginLeft: 'auto', textDecoration: 'none' }}>Raise an issue</Link>
      </div>

      {error && <p role="alert" className="vote-error">{error}</p>}
      {loaded && issues.length === 0 && <p className="comments-empty">No community issues yet. Be the first to raise one.</p>}

      <ul className="issue-rows">
        {issues.map((issue) => (
          <li key={issue.id} className="issue-row">
            <UpvoteButton count={counts[issue.id] ?? issue.upvote_count} active={Boolean(mine[issue.id])} onClick={() => toggle(issue.id)} />
            <div className="issue-row-body">
              <Link href={`/issue/${issue.id}`} className="issue-row-title">{issue.title}</Link>
              <span className="issue-row-meta">{issue.category || 'General'} · {new Date(issue.created_at).toLocaleDateString()}</span>
            </div>
          </li>
        ))}
      </ul>
      <SignInModal open={signInOpen} onClose={closeSignIn} title="Sign in to upvote" note="Sign in, then upvote the issues that matter to you." />
    </section>
  );
}
