'use client';

import React, { useEffect, useState } from 'react';
import {
  computeOpinionShift,
  getSeededHostedDebates,
  type DebateStanceSide,
  type HostedDebate,
  type OpinionShiftSummary,
} from '@/lib/civic/debateArena';

interface DebateWithShift extends HostedDebate {
  opinionShift: OpinionShiftSummary;
}

function withShift(debate: HostedDebate): DebateWithShift {
  return {
    ...debate,
    opinionShift: computeOpinionShift(debate.preTally, debate.postTally),
  };
}

export function DebateArenaClient() {
  const [debates, setDebates] = useState<DebateWithShift[]>(() =>
    getSeededHostedDebates().map(withShift),
  );
  const [activeId, setActiveId] = useState<string>(() => getSeededHostedDebates()[0]?.id ?? '');
  const [hostOpen, setHostOpen] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // Host new debate fields
  const [title, setTitle] = useState('');
  const [resolution, setResolution] = useState('');
  const [category, setCategory] = useState<HostedDebate['category']>('AI Legislation');
  const [format, setFormat] = useState<HostedDebate['format']>('Oxford 3-Round');
  const [openingFor, setOpeningFor] = useState('');
  const [openingForUrl, setOpeningForUrl] = useState('');
  const [openingAgainst, setOpeningAgainst] = useState('');
  const [openingAgainstUrl, setOpeningAgainstUrl] = useState('');

  // Add cited argument fields
  const [argSide, setArgSide] = useState<DebateStanceSide>('for');
  const [argSpeaker, setArgSpeaker] = useState('');
  const [argClaim, setArgClaim] = useState('');
  const [argSourceUrl, setArgSourceUrl] = useState('');
  const [selectedStances, setSelectedStances] = useState<
    Record<string, { pre?: 'for' | 'against' | 'unsure'; post?: 'for' | 'against' | 'unsure' }>
  >({});

  useEffect(() => {
    if (typeof fetch !== 'function') return;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    fetch('/api/debates', { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { debates?: DebateWithShift[] } | null) => {
        if (!controller.signal.aborted && Array.isArray(data?.debates) && data.debates.length > 0) {
          setDebates(data.debates);
        }
      })
      .catch(() => {
        /* Keep seeded flagship debates when offline */
      })
      .finally(() => clearTimeout(timer));
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, []);

  const current = debates.find((d) => d.id === activeId) ?? debates[0];
  if (!current) return null;

  function replaceDebate(updated: DebateWithShift) {
    setDebates((prev) => {
      const exists = prev.some((d) => d.id === updated.id);
      return exists ? prev.map((d) => (d.id === updated.id ? updated : d)) : [updated, ...prev];
    });
  }

  async function submitHostDebate(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch('/api/debates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({
          action: 'host',
          title,
          resolution,
          category,
          format,
          openingFor,
          openingForUrl,
          openingAgainst,
          openingAgainstUrl,
        }),
      });
      const body = (await res.json().catch(() => null)) as {
        debate?: DebateWithShift;
        error?: string;
      } | null;
      if (!res.ok || !body?.debate) {
        setNotice({ ok: false, text: body?.error ?? 'Could not host debate.' });
        return;
      }
      replaceDebate(body.debate);
      setActiveId(body.debate.id);
      setHostOpen(false);
      setTitle('');
      setResolution('');
      setOpeningFor('');
      setOpeningForUrl('');
      setOpeningAgainst('');
      setOpeningAgainstUrl('');
      setNotice({ ok: true, text: 'Hosted debate published with cited opening theses.' });
    } catch {
      setNotice({ ok: false, text: 'Network error while hosting debate.' });
    } finally {
      setBusy(false);
    }
  }

  async function submitArgument(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch('/api/debates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({
          action: 'argument',
          debateId: current.id,
          side: argSide,
          speaker: argSpeaker || 'Civic Participant',
          claim: argClaim,
          sourceUrl: argSourceUrl,
        }),
      });
      const body = (await res.json().catch(() => null)) as {
        debate?: DebateWithShift;
        error?: string;
      } | null;
      if (!res.ok || !body?.debate) {
        setNotice({ ok: false, text: body?.error ?? 'Argument requires a valid https:// citation.' });
        return;
      }
      replaceDebate(body.debate);
      setArgClaim('');
      setArgSourceUrl('');
      setNotice({ ok: true, text: 'Cited argument added to the debate floor.' });
    } catch {
      setNotice({ ok: false, text: 'Network error while submitting argument.' });
    } finally {
      setBusy(false);
    }
  }

  async function recordStance(phase: 'pre' | 'post', choice: 'for' | 'against' | 'unsure') {
    if (busy) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await fetch('/api/debates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({
          action: 'stance',
          debateId: current.id,
          phase,
          choice,
        }),
      });
      const body = (await res.json().catch(() => null)) as {
        debate?: DebateWithShift;
        error?: string;
      } | null;
      if (!res.ok || !body?.debate) {
        setNotice({
          ok: false,
          text: body?.error ?? 'Could not record stance. Try again.',
        });
        return;
      }
      replaceDebate(body.debate);
      setSelectedStances((prev) => ({
        ...prev,
        [current.id]: { ...prev[current.id], [phase]: choice },
      }));
      setNotice({
        ok: true,
        text: `${phase === 'pre' ? 'Pre-debate' : 'Post-debate'} off-chain stance recorded (${choice.toUpperCase()}).`,
      });
    } catch {
      setNotice({ ok: false, text: 'Could not record stance.' });
    } finally {
      setBusy(false);
    }
  }

  const inputStyle: React.CSSProperties = {
    display: 'block',
    width: '100%',
    marginTop: '0.25rem',
    padding: '0.5rem 0.7rem',
    borderRadius: 'var(--r-sm)',
    border: '1px solid var(--border-2)',
    background: 'var(--surface)',
    fontSize: '0.88rem',
  };

  return (
    <section
      aria-labelledby="hosted-arena-heading"
      style={{
        padding: '1.5rem',
        borderRadius: 'var(--r-lg)',
        background: 'var(--surface)',
        border: '1px solid var(--border)',
        marginBottom: '2.5rem',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          gap: '1rem',
          flexWrap: 'wrap',
          marginBottom: '1.1rem',
        }}
      >
        <div>
          <span
            className="mono"
            style={{
              fontSize: '0.73rem',
              fontWeight: 700,
              padding: '0.18rem 0.6rem',
              borderRadius: 'var(--r-pill)',
              background: 'var(--primary-soft)',
              color: 'var(--primary-deep)',
            }}
          >
            Interactive Civic Debate Floor · Off-chain sentiment
          </span>
          <h2 id="hosted-arena-heading" style={{ margin: '0.4rem 0 0.25rem', fontSize: '1.45rem', color: 'var(--ink)' }}>
            Hosted Oxford Debates &amp; Cited Rebuttals
          </h2>
          <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--ink-soft)' }}>
            Host a structured policy debate or contribute a primary-sourced argument. Uncited claims
            are rejected at the trust boundary.
          </p>
        </div>

        <button
          type="button"
          className="btn btn-primary btn-sm"
          aria-expanded={hostOpen}
          onClick={() => setHostOpen((v) => !v)}
        >
          {hostOpen ? 'Close Studio' : '+ Host a New Debate'}
        </button>
      </div>

      {hostOpen && (
        <form
          onSubmit={submitHostDebate}
          aria-label="Host a new structured debate"
          style={{
            padding: '1.15rem',
            borderRadius: 'var(--r-md)',
            background: 'var(--surface-2)',
            border: '1px solid var(--primary)',
            marginBottom: '1.25rem',
            display: 'grid',
            gap: '0.75rem',
          }}
        >
          <h3 style={{ margin: 0, fontSize: '1.05rem', color: 'var(--ink)' }}>
            Host a Cited Civic Debate
          </h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.75rem' }}>
            <label style={{ fontSize: '0.83rem', fontWeight: 600 }}>
              Debate Title
              <input
                style={inputStyle}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Binding Compute Audits vs. Open-Weight Safe Harbor"
                required
                minLength={8}
              />
            </label>
            <label style={{ fontSize: '0.83rem', fontWeight: 600 }}>
              Category
              <select
                style={inputStyle}
                value={category}
                onChange={(e) => setCategory(e.target.value as HostedDebate['category'])}
              >
                <option value="AI Legislation">AI Legislation</option>
                <option value="Bitcoin & PQE">Bitcoin &amp; PQE</option>
                <option value="Legislative Audit">Legislative Audit</option>
                <option value="Cost of Living">Cost of Living</option>
                <option value="Global Governance">Global Governance</option>
              </select>
            </label>
            <label style={{ fontSize: '0.83rem', fontWeight: 600 }}>
              Format
              <select
                style={inputStyle}
                value={format}
                onChange={(e) => setFormat(e.target.value as HostedDebate['format'])}
              >
                <option value="Oxford 3-Round">Oxford 3-Round</option>
                <option value="Rapid Policy Clash">Rapid Policy Clash</option>
                <option value="Citizen Cross-Exam">Citizen Cross-Exam</option>
              </select>
            </label>
          </div>

          <label style={{ fontSize: '0.83rem', fontWeight: 600 }}>
            Formal Resolution
            <input
              style={inputStyle}
              value={resolution}
              onChange={(e) => setResolution(e.target.value)}
              placeholder="Resolved: ..."
              required
              minLength={15}
            />
          </label>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '0.75rem' }}>
            <div>
              <label style={{ fontSize: '0.83rem', fontWeight: 600 }}>
                Opening Thesis (For)
                <textarea
                  style={inputStyle}
                  rows={3}
                  value={openingFor}
                  onChange={(e) => setOpeningFor(e.target.value)}
                  required
                  minLength={15}
                />
              </label>
              <label style={{ fontSize: '0.83rem', fontWeight: 600, display: 'block', marginTop: '0.5rem' }}>
                Primary Source URL (https://)
                <input
                  style={inputStyle}
                  type="url"
                  value={openingForUrl}
                  onChange={(e) => setOpeningForUrl(e.target.value)}
                  placeholder="https://www.nist.gov/..."
                  required
                />
              </label>
            </div>

            <div>
              <label style={{ fontSize: '0.83rem', fontWeight: 600 }}>
                Opening Counter-Thesis (Against)
                <textarea
                  style={inputStyle}
                  rows={3}
                  value={openingAgainst}
                  onChange={(e) => setOpeningAgainst(e.target.value)}
                  required
                  minLength={15}
                />
              </label>
              <label style={{ fontSize: '0.83rem', fontWeight: 600, display: 'block', marginTop: '0.5rem' }}>
                Primary Source URL (https://)
                <input
                  style={inputStyle}
                  type="url"
                  value={openingAgainstUrl}
                  onChange={(e) => setOpeningAgainstUrl(e.target.value)}
                  placeholder="https://eur-lex.europa.eu/..."
                  required
                />
              </label>
            </div>
          </div>

          <div>
            <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
              {busy ? 'Publishing…' : 'Publish Hosted Debate'}
            </button>
          </div>
        </form>
      )}

      {/* Debate Room Switcher */}
      <div
        role="tablist"
        aria-label="Active hosted debates"
        style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', marginBottom: '1.1rem' }}
      >
        {debates.map((d) => (
          <button
            key={d.id}
            type="button"
            role="tab"
            aria-selected={d.id === current.id}
            className={`catchip${d.id === current.id ? ' active' : ''}`}
            onClick={() => {
              setActiveId(d.id);
              setNotice(null);
            }}
          >
            {d.category}: {d.title.slice(0, 44)}
            {d.title.length > 44 ? '…' : ''}
          </button>
        ))}
      </div>

      {/* Selected Hosted Debate Room */}
      <div
        style={{
          padding: '1.15rem',
          borderRadius: 'var(--r-md)',
          background: 'var(--surface-2)',
          border: '1px solid var(--border)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
          <span className="mono" style={{ fontSize: '0.75rem', color: 'var(--primary-deep)', fontWeight: 700 }}>
            {current.format} · {current.category}
          </span>
          <span className="mono" style={{ fontSize: '0.75rem', color: 'var(--muted)' }}>
            Persuasion Delta: {current.opinionShift.netForDeltaPct >= 0 ? '+' : ''}
            {current.opinionShift.netForDeltaPct} pts For ({current.opinionShift.preForPct}% →{' '}
            {current.opinionShift.postForPct}%)
          </span>
        </div>

        <h3 style={{ margin: '0.35rem 0', fontSize: '1.2rem', color: 'var(--ink)' }}>
          {current.title}
        </h3>
        <p style={{ margin: '0 0 1rem', fontSize: '0.9rem', color: 'var(--ink-soft)', fontStyle: 'italic' }}>
          {current.resolution}
        </p>

        {/* Oxford Pre vs Post Stance Poll */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
            gap: '0.75rem',
            marginBottom: '1.1rem',
          }}
        >
          <div
            style={{
              padding: '0.75rem',
              borderRadius: 'var(--r-sm)',
              background: 'var(--surface)',
              border: '1px solid var(--border)',
            }}
          >
            <div style={{ fontSize: '0.78rem', fontWeight: 700, marginBottom: '0.4rem', color: 'var(--ink)' }}>
              Before Reading Arguments ({current.opinionShift.preTotal} voices · Off-chain)
            </div>
            <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
              {(['for', 'against', 'unsure'] as const).map((choice) => {
                const chosen = selectedStances[current.id]?.pre === choice;
                const label =
                  choice === 'for'
                    ? `For (${current.opinionShift.preForPct}%)`
                    : choice === 'against'
                      ? `Against (${current.opinionShift.preAgainstPct}%)`
                      : 'Unsure';
                return (
                  <button
                    key={choice}
                    type="button"
                    aria-pressed={chosen}
                    className={chosen ? 'btn btn-primary btn-sm' : 'btn btn-ghost btn-sm'}
                    onClick={() => recordStance('pre', choice)}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          <div
            style={{
              padding: '0.75rem',
              borderRadius: 'var(--r-sm)',
              background: 'var(--surface)',
              border: '1px solid var(--border)',
            }}
          >
            <div style={{ fontSize: '0.78rem', fontWeight: 700, marginBottom: '0.4rem', color: 'var(--ink)' }}>
              After Reading Arguments ({current.opinionShift.postTotal} voices · Off-chain)
            </div>
            <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
              {(['for', 'against', 'unsure'] as const).map((choice) => {
                const chosen = selectedStances[current.id]?.post === choice;
                const label =
                  choice === 'for'
                    ? `For (${current.opinionShift.postForPct}%)`
                    : choice === 'against'
                      ? `Against (${current.opinionShift.postAgainstPct}%)`
                      : 'Unsure';
                return (
                  <button
                    key={choice}
                    type="button"
                    aria-pressed={chosen}
                    className={chosen ? 'btn btn-primary btn-sm' : 'btn btn-ghost btn-sm'}
                    onClick={() => recordStance('post', choice)}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Cited Debate Rounds */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem', marginBottom: '1.15rem' }}>
          {current.arguments.map((arg) => {
            const sideBadge =
              arg.side === 'for'
                ? { bg: 'var(--for-soft)', fg: 'var(--for)' }
                : arg.side === 'against'
                  ? { bg: 'var(--against-soft)', fg: 'var(--against)' }
                  : { bg: 'var(--primary-soft)', fg: 'var(--primary-deep)' };

            return (
              <article
                key={arg.id}
                style={{
                  padding: '0.9rem 1rem',
                  borderRadius: 'var(--r-sm)',
                  background: 'var(--surface)',
                  border: '1px solid var(--border)',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '0.4rem',
                    marginBottom: '0.35rem',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                    <span
                      style={{
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        padding: '0.12rem 0.55rem',
                        borderRadius: 'var(--r-pill)',
                        background: sideBadge.bg,
                        color: sideBadge.fg,
                      }}
                    >
                      {arg.roundLabel}
                    </span>
                    <strong style={{ fontSize: '0.86rem', color: 'var(--ink)' }}>{arg.speaker}</strong>
                    <span style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>· {arg.role}</span>
                  </div>

                  <span className="mono" style={{ fontSize: '0.72rem', color: 'var(--muted)' }}>
                    {arg.citation.isPrimaryRecord
                      ? 'Primary Public Record'
                      : `Bias: ${arg.citation.bias} · Factuality: ${arg.citation.factuality}`}
                  </span>
                </div>

                <p style={{ margin: '0 0 0.45rem', fontSize: '0.9rem', color: 'var(--ink)' }}>
                  {arg.claim}
                </p>

                <a
                  href={arg.sourceUrl}
                  target="_blank"
                  rel="nofollow noopener noreferrer"
                  style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--primary-deep)', textDecoration: 'underline' }}
                >
                  Cite: {arg.citation.sourceName} ({arg.citation.domain}) ↗
                </a>
              </article>
            );
          })}
        </div>

        {/* Add Cited Argument Form */}
        <form
          onSubmit={submitArgument}
          aria-label="Contribute a cited argument"
          style={{
            padding: '0.95rem',
            borderRadius: 'var(--r-sm)',
            background: 'var(--surface)',
            border: '1px solid var(--border-2)',
            display: 'grid',
            gap: '0.6rem',
          }}
        >
          <div style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--ink)' }}>
            Add a Cited Rebuttal or Bridging Synthesis
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.6rem' }}>
            <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>
              Stance
              <select
                style={inputStyle}
                value={argSide}
                onChange={(e) => setArgSide(e.target.value as DebateStanceSide)}
              >
                <option value="for">For Resolution</option>
                <option value="against">Against Resolution</option>
                <option value="synthesis">Bridging Synthesis</option>
              </select>
            </label>
            <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>
              Speaker / Affiliation
              <input
                style={inputStyle}
                value={argSpeaker}
                onChange={(e) => setArgSpeaker(e.target.value)}
                placeholder="Civic Researcher"
              />
            </label>
            <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>
              Citation URL (https:// required)
              <input
                style={inputStyle}
                type="url"
                value={argSourceUrl}
                onChange={(e) => setArgSourceUrl(e.target.value)}
                placeholder="https://www.gao.gov/..."
                required
              />
            </label>
          </div>
          <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>
            Evidence-Backed Claim
            <textarea
              style={inputStyle}
              rows={2}
              value={argClaim}
              onChange={(e) => setArgClaim(e.target.value)}
              placeholder="State the verifiable claim grounded in your linked primary source..."
              required
              minLength={15}
            />
          </label>
          <div>
            <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
              Submit Cited Argument
            </button>
          </div>
        </form>

        {notice && (
          <p
            role={notice.ok ? 'status' : 'alert'}
            style={{
              marginTop: '0.65rem',
              marginBottom: 0,
              fontSize: '0.85rem',
              fontWeight: 600,
              color: notice.ok ? 'var(--for)' : 'var(--against)',
            }}
          >
            {notice.text}
          </p>
        )}
      </div>
    </section>
  );
}
