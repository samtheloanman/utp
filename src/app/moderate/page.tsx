'use client';

import { Volunteers } from './Volunteers';
import React, { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { TopBar } from '@/components/ui/Shared';

interface QueuedProposal { id: string; title: string; description: string | null; source_url: string | null; category: string | null; reason: string }
interface FeedbackItem { id: string; category: string; message: string; page_url: string | null; status: string; created_at: string; submitter_email: string | null }
interface QueuedComment { id: string; proposal_id: string; body: string; status: string; reports: number }

/** Review queue for moderators. The database decides who is a moderator; this page only shows the result. */
export default function ModeratePage() {
  const [volunteers, showVolunteers] = useState(false);
  const router = useRouter();
  const [state, setState] = useState<'loading' | 'ready' | 'signin' | 'denied' | 'error'>('loading');
  const [proposals, setProposals] = useState<QueuedProposal[]>([]);
  const [comments, setComments] = useState<QueuedComment[]>([]);
  const [note, setNote] = useState('');
  const [feedback, setFeedback] = useState<FeedbackItem[]>([]);
  const [feedbackError, setFeedbackError] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/moderate');
      if (res.status === 401) return setState('signin');
      if (res.status === 403) return setState('denied');
      if (!res.ok) return setState('error');
      const data = await res.json();
      setProposals(data.proposals ?? []);
      setComments(data.comments ?? []);
      const fb = await fetch('/api/feedback?status=new');
      setFeedbackError(!fb.ok);
      setFeedback(fb.ok ? ((await fb.json()).items ?? []) : []);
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

  const markFeedback = async (id: string, status: 'reviewed' | 'done' | 'dismissed') => {
    setNote('');
    try {
      const res = await fetch('/api/feedback', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, status }),
      });
      if (!res.ok) setNote('That change was not saved. Try again.');
      await load();
    } catch {
      setNote('That change was not saved. Try again.');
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
            <div role="group" aria-label="Review category">
              <button className="btn" aria-pressed={!volunteers} onClick={() => showVolunteers(false)}>Content</button>
              <button className="btn" aria-pressed={volunteers} onClick={() => showVolunteers(true)}>Volunteers</button>
            </div>
            {volunteers ? <Volunteers /> : <>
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
            <section className="comments">
              <h2>Feedback <span className="comments-count">{feedback.length}</span></h2>
              {feedbackError && <p role="alert" className="vote-error">Feedback could not be loaded. Try again.</p>}
              {!feedbackError && feedback.length === 0 && <p className="comments-empty">No new feedback.</p>}
              <ul className="comment-list">
                {feedback.map((f) => (
                  <li key={f.id} className="comment">
                    <div className="comment-meta">
                      <b>{f.category}</b>
                      <span>{new Date(f.created_at).toLocaleString()}</span>
                      <span>{f.submitter_email || 'Signed out'}</span>
                    </div>
                    <p className="comment-body">{f.message}</p>
                    {f.page_url && <p className="comment-body">Page: {f.page_url}</p>}
                    <div className="mod-actions">
                      <button type="button" className="btn btn-primary btn-sm" onClick={() => markFeedback(f.id, 'done')}>Done</button>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => markFeedback(f.id, 'reviewed')}>Seen</button>
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => markFeedback(f.id, 'dismissed')}>Dismiss</button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
            </>}
          </>
        )}
      </main>
    </div>
  );
}
