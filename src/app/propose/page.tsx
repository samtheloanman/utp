'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { createBrowserSupabaseClient } from '@/lib/supabaseAuth/browser';

interface Proposal {
  id: string;
  title: string;
  description: string | null;
  source_url: string | null;
  category: string | null;
  bill_id?: string | null;
}

const field: React.CSSProperties = { display: 'block', width: '100%', padding: '0.5rem', margin: '0.25rem 0 0.75rem', border: '1px solid var(--border, #ccc)', borderRadius: 8 };

export default function ProposePage() {
  return (
    <Suspense>
      <ProposeForm />
    </Suspense>
  );
}

function ProposeForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [title, setTitle] = useState(() => (params.get('title') ?? '').slice(0, 200));
  const [sourceUrl, setSourceUrl] = useState(params.get('sourceUrl') ?? '');
  const billId = params.get('billId');
  const [description, setDescription] = useState(
    () => (params.get('description') ?? '').slice(0, 2000),
  );
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    const supabase = createBrowserSupabaseClient();
    if (!supabase?.auth?.getSession) {
      setSignedIn(false);
      return;
    }
    Promise.resolve(supabase.auth.getSession())
      .then((res) => {
        if (active) setSignedIn(Boolean(res?.data?.session));
      })
      .catch(() => {
        if (active) setSignedIn(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/propose');
      if (res.ok) setProposals(((await res.json()) as { proposals?: Proposal[] }).proposals ?? []);
    } catch { /* list stays as it was */ }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setNote(null);
    try {
      const res = await fetch('/api/propose', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, description, sourceUrl, ...(billId ? { billId } : {}) }),
      });
      if (res.status === 401) {
        router.push('/login?redirect=/propose');
        return;
      }
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setNote({ ok: false, text: body.error ?? 'The proposal could not be saved.' });
        return;
      }
      setNote({ ok: true, text: 'Submitted for review. It appears publicly once a moderator approves it.' });
      setTitle(''); setDescription(''); setSourceUrl('');
      await load();
    } catch {
      setNote({ ok: false, text: 'The proposal could not be saved.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ padding: '2rem', maxWidth: 720, margin: '0 auto' }}>
      <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', marginBottom: '0.75rem', fontSize: '0.88rem' }}>
        <Link href="/" style={{ color: 'var(--primary-deep, #0E7C96)', textDecoration: 'underline' }}>
          ← Civic Hub
        </Link>
        <Link href="/audit" style={{ color: 'var(--primary-deep, #0E7C96)', textDecoration: 'underline' }}>
          Browse People’s Charter Clean Legislation Templates →
        </Link>
      </div>
      <h1 style={{ fontSize: '2rem', fontWeight: 'bold', marginBottom: '0.5rem' }}>Propose an action</h1>
      <p>Put an issue in front of the community. Link the bill or article it is about so others can check it.</p>
      {signedIn === false && (
        <div
          role="note"
          style={{
            marginTop: '1rem',
            padding: '0.75rem 1rem',
            borderRadius: 'var(--r-sm, 9px)',
            background: 'var(--primary-soft, #E2F3F7)',
            border: '1px solid var(--primary, #17A6C8)',
            color: 'var(--ink, #082A33)',
            fontSize: '0.92rem',
          }}
        >
          You&apos;ll need to{' '}
          <Link href="/login?redirect=/propose" style={{ fontWeight: 600, color: 'var(--primary-deep, #0E7C96)', textDecoration: 'underline' }}>
            sign in
          </Link>{' '}
          before submitting a proposal.
        </div>
      )}
      <form onSubmit={submit} style={{ marginTop: '1rem' }}>
        <label>Title
          <input style={field} value={title} onChange={(e) => setTitle(e.target.value)} minLength={5} maxLength={200} required />
        </label>
        <label>Source link
          <input style={field} type="url" value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} placeholder="https://" />
        </label>
        <label>Why it matters
          <textarea style={field} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={2000} rows={4} />
        </label>
        <button className="btn" type="submit" disabled={busy}>{busy ? 'Submitting…' : 'Submit proposal'}</button>
      </form>
      {note && <p role={note.ok ? 'status' : 'alert'} style={{ marginTop: '0.75rem' }}>{note.text}</p>}

      <h2 style={{ fontSize: '1.25rem', fontWeight: 'bold', marginTop: '2rem' }}>Open proposals</h2>
      {proposals.length === 0 ? <p>No proposals yet.</p> : (
        <ul>
          {proposals.map((p) => (
            <li key={p.id} style={{ margin: '0.5rem 0' }}>
              <b>{p.title}</b>
              {p.source_url ? <> · <a href={p.source_url} target="_blank" rel="noopener noreferrer">source</a></> : null}
              {p.bill_id ? <> · <a href={`/bill/${p.bill_id}`}>vote on the bill</a></> : null}
              {p.description ? <div style={{ fontSize: 14 }}>{p.description}</div> : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
