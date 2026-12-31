'use client';

import React, { useState } from 'react';
import { usePathname } from 'next/navigation';
import { FEEDBACK_CATEGORIES } from '@/lib/feedback';

type SendState = 'idle' | 'sending' | 'done' | 'error' | 'limited';

/** Floating "Feedback" button on every page. Anyone can send; signed-in people are recorded by the server. */
export function FeedbackWidget() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState<string>('bug');
  const [message, setMessage] = useState('');
  const [website, setWebsite] = useState(''); // honeypot: humans never see it
  const [state, setState] = useState<SendState>('idle');

  React.useEffect(() => {
    const onOpen = (ev: Event) => {
      const detail = (ev as CustomEvent<{ category?: string; prefill?: string }>).detail;
      if (detail?.category) setCategory(detail.category);
      if (detail?.prefill) setMessage(detail.prefill);
      setState('idle');
      setOpen(true);
    };
    window.addEventListener('utp:open-feedback', onOpen);
    return () => window.removeEventListener('utp:open-feedback', onOpen);
  }, []);

  if (pathname?.startsWith('/embed')) return null;

  const close = () => {
    setOpen(false);
    setState('idle');
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setState('sending');
    try {
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ category, message, website, pageUrl: window.location.pathname + window.location.search }),
      });
      if (res.status === 429) return setState('limited');
      if (!res.ok) return setState('error');
      setMessage('');
      setState('done');
    } catch {
      setState('error');
    }
  };

  return (
    <div className="feedback-widget">
      {open ? (
        <form className="feedback-panel" onSubmit={submit} aria-label="Send feedback">
          <div className="feedback-head">
            <h2>Send feedback</h2>
            <button type="button" className="feedback-close" aria-label="Close" onClick={close}>×</button>
          </div>
          {state === 'done' ? (
            <p className="feedback-thanks">Thanks — we read every message.</p>
          ) : (
            <>
              <label className="feedback-label" htmlFor="feedback-type">Type</label>
              <select id="feedback-type" value={category} onChange={(e) => setCategory(e.target.value)}>
                {FEEDBACK_CATEGORIES.map(([id, label]) => (
                  <option key={id} value={id}>{label}</option>
                ))}
              </select>
              <label className="feedback-label" htmlFor="feedback-message">Message</label>
              <textarea
                id="feedback-message"
                required
                minLength={3}
                maxLength={2000}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="What happened, or what would make UTP better?"
              />
              <input
                className="feedback-hp"
                tabIndex={-1}
                autoComplete="off"
                aria-hidden="true"
                name="website"
                value={website}
                onChange={(e) => setWebsite(e.target.value)}
              />
              {state === 'error' && <p role="alert" className="vote-error">Could not send. Try again.</p>}
              {state === 'limited' && <p role="alert" className="vote-error">Too many messages right now. Try again later.</p>}
              <button type="submit" className="btn btn-primary btn-sm" disabled={state === 'sending'}>
                {state === 'sending' ? 'Sending…' : 'Send'}
              </button>
            </>
          )}
        </form>
      ) : (
        <button type="button" className="btn btn-primary btn-sm feedback-open" onClick={() => setOpen(true)}>
          Feedback
        </button>
      )}
    </div>
  );
}
