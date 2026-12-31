'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { SignInModal } from '@/components/auth/SignInModal';
import type { CommentDto, CommentPage } from '@/lib/stories/types';

interface CommentRow {
  id: string;
  parent_id?: string | null;
  body: string;
  created_at: string;
  author_name: string;
  reply_count?: number;
}

const MAX = 2000;
const PAGE_LIMIT = 50;

export interface CommentsProps {
  proposalId?: string;
  storyId?: string;
}

/**
 * Plain-text cursor-paged discussion with 1-level replies under an issue, ballot, or story.
 * Comment text is always rendered as text nodes, never as HTML.
 */
export function Comments({ proposalId, storyId }: CommentsProps) {
  const [comments, setComments] = useState<CommentRow[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [reported, setReported] = useState<Record<string, boolean>>({});
  const [signInOpen, setSignInOpen] = useState(false);

  const [openReplies, setOpenReplies] = useState<Record<string, boolean>>({});
  const [repliesByParent, setRepliesByParent] = useState<Record<string, CommentDto[]>>({});
  const [replyCursorByParent, setReplyCursorByParent] = useState<Record<string, string | null>>({});
  const [loadingMoreReplies, setLoadingMoreReplies] = useState<Record<string, boolean>>({});
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [replyBusy, setReplyBusy] = useState(false);

  const buildThreadQuery = useCallback(
    (extra?: Record<string, string>) => {
      const sp = new URLSearchParams();
      if (proposalId) sp.set('proposalId', proposalId);
      else if (storyId) sp.set('storyId', storyId);
      if (extra) {
        for (const [k, v] of Object.entries(extra)) sp.set(k, v);
      }
      return sp.toString();
    },
    [proposalId, storyId],
  );

  const load = useCallback(async () => {
    if (!proposalId && !storyId) return;
    try {
      const res = await fetch(`/api/issue/comments?${buildThreadQuery()}`);
      if (res.ok) {
        const data = (await res.json()) as { comments?: CommentRow[]; nextCursor?: string | null };
        setComments(data.comments ?? []);
        setNextCursor(data.nextCursor ?? null);
      }
    } catch {
      // The thread stays as it was; posting still reports its own errors.
    }
  }, [proposalId, storyId, buildThreadQuery]);

  useEffect(() => {
    void load();
  }, [load]);

  const loadMore = async () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const res = await fetch(
        `/api/issue/comments?${buildThreadQuery({ cursor: nextCursor, limit: String(PAGE_LIMIT) })}`,
      );
      if (res.ok) {
        const data = (await res.json()) as CommentPage;
        setComments((prev) => {
          const seen = new Set(prev.map((c) => c.id));
          return [...prev, ...(data.comments ?? []).filter((c) => !seen.has(c.id))];
        });
        setNextCursor(data.nextCursor ?? null);
      }
    } catch {
      setNote({ ok: false, text: 'Could not load older comments. Try again.' });
    } finally {
      setLoadingMore(false);
    }
  };

  const loadReplies = useCallback(
    async (parentId: string) => {
      try {
        const res = await fetch(
          `/api/issue/comments?${buildThreadQuery({ parentId, limit: String(PAGE_LIMIT) })}`,
        );
        if (res.ok) {
          const data = (await res.json()) as CommentPage;
          setRepliesByParent((prev) => ({ ...prev, [parentId]: data.comments ?? [] }));
          setReplyCursorByParent((prev) => ({ ...prev, [parentId]: data.nextCursor ?? null }));
        }
      } catch {
        // Keep previously loaded replies if network fails
      }
    },
    [buildThreadQuery],
  );

  const loadMoreReplies = async (parentId: string) => {
    const cursor = replyCursorByParent[parentId];
    if (!cursor || loadingMoreReplies[parentId]) return;
    setLoadingMoreReplies((prev) => ({ ...prev, [parentId]: true }));
    try {
      const res = await fetch(
        `/api/issue/comments?${buildThreadQuery({ parentId, cursor, limit: String(PAGE_LIMIT) })}`,
      );
      if (res.ok) {
        const data = (await res.json()) as CommentPage;
        setRepliesByParent((prev) => {
          const existing = prev[parentId] ?? [];
          const seen = new Set(existing.map((r) => r.id));
          return {
            ...prev,
            [parentId]: [...existing, ...(data.comments ?? []).filter((r) => !seen.has(r.id))],
          };
        });
        setReplyCursorByParent((prev) => ({ ...prev, [parentId]: data.nextCursor ?? null }));
      }
    } catch {
      setNote({ ok: false, text: 'Could not load more replies. Try again.' });
    } finally {
      setLoadingMoreReplies((prev) => ({ ...prev, [parentId]: false }));
    }
  };

  const toggleReplies = (parentId: string) => {
    const nextOpen = !openReplies[parentId];
    setOpenReplies((prev) => ({ ...prev, [parentId]: nextOpen }));
    if (nextOpen) void loadReplies(parentId);
  };

  const fail = (status: number, fallback: string) => {
    if (status === 401) setSignInOpen(true);
    else setNote({ ok: false, text: status === 429 ? 'You are doing that too often. Try again later.' : fallback });
  };

  const buildPostPayload = (bodyText: string, parentId?: string) => {
    const payload: Record<string, string> = { body: bodyText };
    if (proposalId) payload.proposalId = proposalId;
    else if (storyId) payload.storyId = storyId;
    if (parentId) payload.parentId = parentId;
    return payload;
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
        body: JSON.stringify(buildPostPayload(body)),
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

  const submitReply = async (e: React.FormEvent, parentId: string) => {
    e.preventDefault();
    const body = replyText.trim();
    if (!body || replyBusy) return;
    setReplyBusy(true);
    setNote(null);
    try {
      const res = await fetch('/api/issue/comments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildPostPayload(body, parentId)),
      });
      if (!res.ok) {
        fail(res.status, 'Your reply was not posted. Try again.');
        return;
      }
      setReplyText('');
      setReplyingTo(null);
      setOpenReplies((prev) => ({ ...prev, [parentId]: true }));
      await Promise.all([load(), loadReplies(parentId)]);
    } catch {
      setNote({ ok: false, text: 'Your reply was not posted. Try again.' });
    } finally {
      setReplyBusy(false);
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
      <h2 id="comments-title">
        Discussion <span className="comments-count">{comments.length}{nextCursor ? '+' : ''}</span>
      </h2>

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
        {comments.map((c) => {
          const replyCount = c.reply_count ?? 0;
          const isRepliesOpen = Boolean(openReplies[c.id]);
          const loadedReplies = repliesByParent[c.id] ?? [];
          const isReplying = replyingTo === c.id;

          return (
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

              <div className="comment-reply-bar">
                <button
                  type="button"
                  className="comment-reply-trigger"
                  onClick={() => {
                    setReplyingTo(isReplying ? null : c.id);
                    setReplyText('');
                  }}
                >
                  {isReplying ? 'Cancel reply' : 'Reply'}
                </button>

                {replyCount > 0 && (
                  <button
                    type="button"
                    className="comment-reply-trigger"
                    aria-expanded={isRepliesOpen}
                    onClick={() => toggleReplies(c.id)}
                  >
                    {isRepliesOpen
                      ? `Hide ${replyCount} ${replyCount === 1 ? 'reply' : 'replies'}`
                      : `View ${replyCount} ${replyCount === 1 ? 'reply' : 'replies'}`}
                  </button>
                )}
              </div>

              {isReplying && (
                <form className="comment-reply-form" onSubmit={(e) => void submitReply(e, c.id)}>
                  <label htmlFor={`reply-box-${c.id}`} className="sr-only">
                    Reply to {c.author_name}
                  </label>
                  <textarea
                    id={`reply-box-${c.id}`}
                    value={replyText}
                    maxLength={MAX}
                    rows={2}
                    placeholder={`Reply to ${c.author_name}…`}
                    onChange={(e) => setReplyText(e.target.value)}
                  />
                  <div className="comment-form-foot">
                    <span>{replyText.length}/{MAX}</span>
                    <button type="submit" className="btn btn-primary btn-sm" disabled={replyBusy || !replyText.trim()}>
                      {replyBusy ? 'Replying…' : 'Post reply'}
                    </button>
                  </div>
                </form>
              )}

              {isRepliesOpen && loadedReplies.length > 0 && (
                <>
                  <ul className="comment-replies">
                    {loadedReplies.map((rep) => (
                      <li key={rep.id} className="comment comment-reply-item">
                        <div className="comment-meta">
                          <b>{rep.author_name}</b>
                          <time dateTime={rep.created_at}>{new Date(rep.created_at).toLocaleString()}</time>
                          {reported[rep.id] ? (
                            <span className="comment-reported">Reported</span>
                          ) : (
                            <button type="button" className="comment-report" onClick={() => report(rep.id)}>
                              Report
                            </button>
                          )}
                        </div>
                        <p className="comment-body">{rep.body}</p>
                      </li>
                    ))}
                  </ul>
                  {replyCursorByParent[c.id] && (
                    <div style={{ marginTop: 8 }}>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        disabled={Boolean(loadingMoreReplies[c.id])}
                        onClick={() => void loadMoreReplies(c.id)}
                      >
                        {loadingMoreReplies[c.id] ? 'Loading replies…' : 'Load more replies'}
                      </button>
                    </div>
                  )}
                </>
              )}
            </li>
          );
        })}
      </ul>

      {nextCursor && (
        <div style={{ marginTop: 14, display: 'flex', justifyContent: 'center' }}>
          <button type="button" className="btn btn-ghost btn-sm" disabled={loadingMore} onClick={() => void loadMore()}>
            {loadingMore ? 'Loading comments…' : 'Load more comments'}
          </button>
        </div>
      )}

      <SignInModal
        open={signInOpen}
        onClose={() => setSignInOpen(false)}
        title="Sign in to join the discussion"
        note="Sign in, then post your comment or report."
      />
    </section>
  );
}
