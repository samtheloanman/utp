'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { SignInModal } from '@/components/auth/SignInModal';

interface Comment {
  id: string;
  body: string;
  created_at: string;
  author_name: string;
}

const MAX = 2000;

/** Plain-text discussion under an issue or ballot. Comment text is rendered as text, never as HTML. */
export function Comments({ proposalId }: { proposalId: string }) {
  const [comments, setComments] = useState<Comment[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [reported, setReported] = useState<Record<string, boolean>>({});
  const [signInOpen, setSignInOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/issue/comments?proposalId=${encodeURIComponent(proposalId)}`);
      if (res.ok) setComments((await res.json()).comments ?? []);
    } catch {
      // The thread stays as it was; posting still reports its own errors.
    }
  }, [proposalId]);

  useEffect(() => {
    void load();
  }, [load]);

  const fail = (status: number, fallback: string) => {
    if (status === 401) setSignInOpen(true);
    else setNote({ ok: false, text: status === 429 ? 'You are doing that too often. Try again later.' : fallback });
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const body = text.trim();
    if (!body || busy) return;
    setBusy(true);
    setNote(null);
    try {
      const res = await fetch('/api/issue/comments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ proposalId, body }),
      });
      if (!res.ok) {
        fail(res.status, 'Your comment was not posted. Try again.');
        return;
      }
      setText('');
      await load();
    } catch {
      setNote({ ok: false, text: 'Your comment was not posted. Try again.' });
    } finally {
      setBusy(false);
    }
  };

  const report = async (id: string) => {
    setNote(null);
    try {
      const res = await fetch('/api/issue/report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetType: 'comment', targetId: id }),
      });
      if (!res.ok) {
        fail(res.status, 'The report was not sent. Try again.');
        return;
      }
      setReported((prev) => ({ ...prev, [id]: true }));
    } catch {
      setNote({ ok: false, text: 'The report was not sent. Try again.' });
    }
  };

  return (
    <section className="comments" aria-labelledby="comments-title">
      <h2 id="comments-title">Discussion <span className="comments-count">{comments.length}</span></h2>

      <form onSubmit={submit} className="comment-form">
        <label htmlFor="comment-body" className="sr-only">Add a comment</label>
        <textarea
          id="comment-body"
          value={text}
          maxLength={MAX}
          rows={3}
          placeholder="Add to the discussion. Plain text only."
          onChange={(e) => setText(e.target.value)}
        />
        <div className="comment-form-foot">
          <span>{text.length}/{MAX}</span>
          <button type="submit" className="btn btn-primary btn-sm" disabled={busy || !text.trim()}>
            {busy ? 'Posting…' : 'Post comment'}
          </button>
        </div>
      </form>
      {note && <p role={note.ok ? 'status' : 'alert'} className={note.ok ? 'vote-ok' : 'vote-error'}>{note.text}</p>}

      {comments.length === 0 && <p className="comments-empty">No comments yet.</p>}
      <ul className="comment-list">
        {comments.map((c) => (
          <li key={c.id} className="comment">
            <div className="comment-meta">
              <b>{c.author_name}</b>
              <time dateTime={c.created_at}>{new Date(c.created_at).toLocaleString()}</time>
              {reported[c.id] ? (
                <span className="comment-reported">Reported</span>
              ) : (
                <button type="button" className="comment-report" onClick={() => report(c.id)}>Report</button>
              )}
            </div>
            <p className="comment-body">{c.body}</p>
          </li>
        ))}
      </ul>
      <SignInModal open={signInOpen} onClose={() => setSignInOpen(false)} title="Sign in to join the discussion" note="Sign in, then post your comment or report." />
    </section>
  );
}
