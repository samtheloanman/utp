'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { TopBar } from '@/components/ui/Shared';

interface QueuedProposal { id: string; title: string; description: string | null; source_url: string | null; category: string | null; reason: string }
interface QueuedComment { id: string; proposal_id: string; body: string; status: string; reports: number }

/** Review queue for moderators. The database decides who is a moderator; this page only shows the result. */
export default function ModeratePage() {
  const router = useRouter();
  const [state, setState] = useState<'loading' | 'ready' | 'signin' | 'denied' | 'error'>('loading');
  const [proposals, setProposals] = useState<QueuedProposal[]>([]);
  const [comments, setComments] = useState<QueuedComment[]>([]);
  const [note, setNote] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/moderate');
      if (res.status === 401) return setState('signin');
      if (res.status === 403) return setState('denied');
      if (!res.ok) return setState('error');
      const data = await res.json();
      setProposals(data.proposals ?? []);
      setComments(data.comments ?? []);
      setState('ready');
    } catch {
      setState('error');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const decide = async (targetType: 'proposal' | 'comment', targetId: string, approve: boolean) => {
    setNote('');
    try {
      const res = await fetch('/api/moderate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetType, targetId, approve }),
      });
      if (!res.ok) setNote('That decision was not saved. Try again.');
      await load();
    } catch {
      setNote('That decision was not saved. Try again.');
    }
  };

  return (
    <div className="app">
      <TopBar onHome={() => router.push('/')} />
      <main className="ballot-detail">
        <h1>Review queue</h1>
        {state === 'loading' && <p>Loading…</p>}
        {state === 'signin' && <p>Sign in to see the review queue. <a href="/login?redirect=/moderate">Sign in</a></p>}
        {state === 'denied' && <p>Only moderators can see this page.</p>}
        {state === 'error' && <p role="alert" className="vote-error">The queue could not be loaded. Try again.</p>}
        {note && <p role="alert" className="vote-error">{note}</p>}

        {state === 'ready' && (
          <>
            <section className="comments">
              <h2>Issues <span className="comments-count">{proposals.length}</span></h2>
              {proposals.length === 0 && <p className="comments-empty">Nothing waiting.</p>}
              <ul className="comment-list">
                {proposals.map((p) => (
                  <li key={p.id + p.reason} className="comment">
                    <div className="comment-meta"><b>{p.reason === 'pending' ? 'New issue' : 'Reported issue'}</b><span>{p.category || 'General'}</span></div>
                    <p className="comment-body"><b>{p.title}</b>{p.description ? ` — ${p.description}` : ''}</p>
                    {p.source_url && <p className="comment-body">{p.source_url}</p>}
                    <div className="mod-actions">
                      <button type="button" className="btn btn-primary btn-sm" onClick={() => decide('proposal', p.id, true)}>{p.reason === 'pending' ? 'Approve' : 'Keep'}</button>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => decide('proposal', p.id, false)}>{p.reason === 'pending' ? 'Reject' : 'Remove'}</button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
            <section className="comments">
              <h2>Comments <span className="comments-count">{comments.length}</span></h2>
              {comments.length === 0 && <p className="comments-empty">Nothing waiting.</p>}
              <ul className="comment-list">
                {comments.map((c) => (
                  <li key={c.id} className="comment">
                    <div className="comment-meta"><b>{c.reports} {c.reports === 1 ? 'report' : 'reports'}</b><span>{c.status}</span></div>
                    <p className="comment-body">{c.body}</p>
                    <div className="mod-actions">
                      <button type="button" className="btn btn-primary btn-sm" onClick={() => decide('comment', c.id, true)}>Keep</button>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => decide('comment', c.id, false)}>Hide</button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
