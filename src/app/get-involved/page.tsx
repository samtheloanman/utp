'use client';

import { useState, type FormEvent } from 'react';
import { clubTrack, tracks } from '@/lib/volunteer';

const field = 'mt-2 block w-full rounded-xl border border-[var(--border-2)] bg-[var(--surface)] p-3';

export default function GetInvolved() {
  const [track, setTrack] = useState('');
  const [status, setStatus] = useState<'idle' | 'sending' | 'done' | 'error'>('idle');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setStatus('sending');
    try {
      const result = await fetch('/api/volunteer', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.fromEntries(data)), signal: AbortSignal.timeout(10000),
      });
      setStatus(result.status === 201 ? 'done' : 'error');
    } catch {
      setStatus('error');
    }
  }

  return (
    <main className="mx-auto max-w-xl px-5 py-12">
      <h1 className="text-4xl font-bold">Get involved</h1>
      <p className="my-4">Bring a bill to your classroom, help host a local discussion or contribute code.</p>
      {status === 'done' ? <p role="status">Thanks for volunteering. We received your signup.</p> : (
        <form onSubmit={submit} className="grid gap-5 rounded-3xl bg-[var(--surface)] p-6 shadow-md">
          <label>How would you like to help?
            <select required name="track" className={field} value={track} onChange={e => setTrack(e.target.value)}>
              <option value="">Choose a track</option>
              {tracks.map(name => <option key={name}>{name}</option>)}
            </select>
          </label>
          {track === clubTrack && <label>School or college
            <input className={field} name="school" maxLength={120} required pattern=".*\S.*" />
          </label>}
          <label>Contact email
            <input className={field} name="email" type="email" autoComplete="email" required maxLength={254} />
          </label>
          <input name="website" hidden autoComplete="off" />
          <p className="text-sm">Students, ask an adult adviser to sign up. Please omit student details.
            By submitting, you agree that Uniting the People moderators may contact you about this opportunity.</p>
          {status === 'error' && <p role="alert">We couldn’t confirm your signup. Check your details and try again.</p>}
          <button disabled={status === 'sending'} className="btn btn-primary">
            {status === 'sending' ? 'Sending…' : 'Sign up to volunteer'}
          </button>
        </form>
      )}
    </main>
  );
}
