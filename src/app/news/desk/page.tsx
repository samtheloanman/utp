'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { TopBar } from '@/components/ui/Shared';

interface QueuedDossier {
  id: string;
  cluster_key: string;
  headline: string;
  executive_summary: string;
  key_points: Array<{ statement: string; sourceName: string; sourceUrl: string }>;
  takeaways: string[];
  correlated_solutions: Array<{ title: string; mechanism: string }>;
  source_items: Array<{ name: string; url: string; lens?: string }>;
  decision_audit: { averageFactScore?: number };
  status: string;
}

interface EditorialArticleItem {
  id: string;
  slug: string;
  dossier_id: string | null;
  title: string;
  subtitle: string | null;
  final_summary: string;
  final_body: string;
  key_takeaways: string[];
  cited_sources: Array<{ name: string; url: string; lens?: string }>;
  correlated_solutions: Array<{ title: string; mechanism: string }>;
  status: 'draft' | 'published' | 'archived';
  license: string;
}

interface SyndicationPacketView {
  substackGhostHtml: string;
  mediumCanonicalMarkdown: string;
  pressPitchText: string;
}

function toSlug(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 90);
}

export default function EditorialDeskPage() {
  const router = useRouter();
  const [viewState, setViewState] = useState<'loading' | 'signin' | 'denied' | 'error' | 'ready'>('loading');
  const [dossiers, setDossiers] = useState<QueuedDossier[]>([]);
  const [articles, setArticles] = useState<EditorialArticleItem[]>([]);
  const [statusMsg, setStatusMsg] = useState('');

  const [activeDossierId, setActiveDossierId] = useState<string>('');
  const [slug, setSlug] = useState('');
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [finalSummary, setFinalSummary] = useState('');
  const [finalBody, setFinalBody] = useState('');
  const [citedSources, setCitedSources] = useState<Array<{ name: string; url: string; lens?: string }>>([]);
  const [takeaways, setTakeaways] = useState<string[]>([]);
  const [solutions, setSolutions] = useState<Array<{ title: string; mechanism: string }>>([]);
  const [packets, setPackets] = useState<Record<string, SyndicationPacketView>>({});

  const loadQueue = useCallback(async () => {
    try {
      const res = await fetch('/api/news/editorial');
      if (res.status === 401) return setViewState('signin');
      if (res.status === 403) return setViewState('denied');
      if (!res.ok) return setViewState('error');
      const data = (await res.json()) as { dossiers?: QueuedDossier[]; articles?: EditorialArticleItem[] };
      setDossiers(data.dossiers ?? []);
      setArticles(data.articles ?? []);
      setViewState('ready');
    } catch {
      setViewState('error');
    }
  }, []);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  const loadDossierIntoEditor = (d: QueuedDossier) => {
    setActiveDossierId(d.id);
    setSlug(toSlug(d.cluster_key || d.headline));
    setTitle(d.headline);
    setSubtitle('Human-verified cross-spectrum synthesis');
    setFinalSummary(d.executive_summary.slice(0, 360));
    setFinalBody(
      [
        d.executive_summary,
        '',
        ...d.key_points.map((kp) => `• ${kp.statement} (${kp.sourceUrl})`),
      ].join('\n'),
    );
    setCitedSources(d.source_items ?? []);
    setTakeaways(d.takeaways ?? []);
    setSolutions(d.correlated_solutions ?? []);
    setStatusMsg(`Loaded dossier "${d.headline}" into human editor.`);
  };

  const triggerAutoresearch = async () => {
    setStatusMsg('Running live multi-perspective source AutoResearch...');
    const res = await fetch('/api/news/editorial', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'run_autoresearch' }),
    });
    if (!res.ok) {
      setStatusMsg('AutoResearch logging failed. Try again.');
      return;
    }
    const body = (await res.json()) as { loggedCount?: number };
    setStatusMsg(`Logged ${body.loggedCount ?? 0} multi-source dossiers into pending_review.`);
    await loadQueue();
  };

  const saveAndOptionallyPublish = async (publishNow: boolean) => {
    setStatusMsg('');
    const saveRes = await fetch('/api/news/editorial', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'save_draft',
        slug,
        dossierId: activeDossierId || undefined,
        title,
        subtitle,
        finalSummary,
        finalBody,
        keyTakeaways: takeaways,
        correlatedSolutions: solutions,
        citedSources,
      }),
    });
    if (!saveRes.ok) {
      setStatusMsg('Could not save draft. Ensure slug, title, and summary meet length rules.');
      return;
    }
    const saved = (await saveRes.json()) as { id: string };
    if (publishNow) {
      const pubRes = await fetch('/api/news/editorial', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'finalize',
          articleId: saved.id,
          finalBody,
        }),
      });
      if (!pubRes.ok) {
        setStatusMsg('Human Gate refused publication: body must be >= 120 characters of verified prose.');
        await loadQueue();
        return;
      }
      setStatusMsg('Published through Human Editorial Gate and live on CC-BY RSS/JSON Feeds.');
    } else {
      setStatusMsg('Saved human draft (remains private until finalized).');
    }
    await loadQueue();
  };

  const requestSyndication = async (articleId: string, channel: 'press_packet' | 'postiz') => {
    setStatusMsg('');
    const res = await fetch('/api/news/editorial/syndicate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ articleId, channel }),
    });
    const body = (await res.json()) as { message?: string; packets?: SyndicationPacketView; draftId?: string };
    if (!res.ok) {
      setStatusMsg(body.message ?? 'Syndication action failed.');
      return;
    }
    if (channel === 'press_packet' && body.packets) {
      setPackets((prev) => ({ ...prev, [articleId]: body.packets! }));
      setStatusMsg('Generated Substack/Ghost HTML, Medium Markdown, and Press Pitch Packet.');
    } else {
      setStatusMsg(`Staged Postiz Draft (${body.draftId ?? 'draft'}) — awaiting manual approval in Postiz.`);
    }
  };

  return (
    <div className="app">
      <TopBar onHome={() => router.push('/')} />
      <main style={{ maxWidth: 1040, margin: '0 auto', padding: '2rem 1.25rem 4rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.25rem' }}>
          <div>
            <h1 style={{ fontSize: '1.9rem', fontWeight: 800, color: 'var(--ink)', margin: 0 }}>
              Human Editorial Gate &amp; Syndication Desk
            </h1>
            <p style={{ color: 'var(--ink-soft)', margin: '0.35rem 0 0' }}>
              All automated source research is logged here. Only a human moderator/writer can finalize articles or stage outbound syndication.
            </p>
          </div>
          <Link href="/news" style={{ color: 'var(--primary-deep)', fontWeight: 600 }}>
            ← Back to Multipolar Wire
          </Link>
        </div>

        {viewState === 'loading' && <p style={{ color: 'var(--muted)' }}>Loading editorial queue…</p>}
        {viewState === 'signin' && (
          <p>
            Sign in as a moderator to access the Human Editorial Gate.{' '}
            <a href="/login?redirect=/news/desk" style={{ color: 'var(--primary-deep)', fontWeight: 600 }}>
              Sign in
            </a>
          </p>
        )}
        {viewState === 'denied' && <p>Only moderators may review research dossiers and finalize articles.</p>}
        {viewState === 'error' && (
          <p role="alert" className="vote-error">
            Editorial queue could not be loaded.
          </p>
        )}
        {statusMsg && (
          <div
            role="status"
            style={{
              padding: '0.7rem 1rem',
              marginBottom: '1rem',
              borderRadius: 'var(--r-sm, 9px)',
              background: 'var(--primary-soft)',
              color: 'var(--ink)',
              fontSize: '0.88rem',
            }}
          >
            {statusMsg}
          </div>
        )}

        {viewState === 'ready' && (
          <div style={{ display: 'grid', gap: '1.75rem' }}>
            <section
              style={{
                padding: '1.2rem',
                background: 'var(--surface)',
                border: '1px solid var(--border)',
                borderRadius: 'var(--r-md, 13px)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '0.85rem' }}>
                <h2 style={{ fontSize: '1.15rem', fontWeight: 700, margin: 0, color: 'var(--ink)' }}>
                  1. Logged Research Dossiers ({dossiers.length})
                </h2>
                <button type="button" className="btn btn-primary btn-sm" onClick={triggerAutoresearch}>
                  Run &amp; Log Multi-Source AutoResearch
                </button>
              </div>
              {dossiers.length === 0 ? (
                <p style={{ color: 'var(--muted)', fontSize: '0.88rem', margin: 0 }}>
                  No dossiers logged yet. Run AutoResearch to snapshot live cross-spectrum clusters for human editing.
                </p>
              ) : (
                <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: '0.75rem' }}>
                  {dossiers.map((d) => (
                    <li
                      key={d.id}
                      style={{
                        padding: '0.85rem',
                        border: '1px solid var(--border)',
                        borderRadius: 'var(--r-sm, 9px)',
                        background: 'var(--surface-2)',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.75rem', flexWrap: 'wrap' }}>
                        <strong style={{ color: 'var(--ink)' }}>{d.headline}</strong>
                        <span style={{ fontSize: '0.76rem', color: 'var(--primary-deep)', fontWeight: 700 }}>
                          {d.status} · Fact {d.decision_audit?.averageFactScore ?? 0}/100
                        </span>
                      </div>
                      <p style={{ fontSize: '0.84rem', color: 'var(--ink-soft)', margin: '0.35rem 0 0.6rem' }}>
                        {d.executive_summary}
                      </p>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => loadDossierIntoEditor(d)}
                      >
                        Load into Human Writer
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section
              style={{
                padding: '1.2rem',
                background: 'var(--surface)',
                border: '1px solid var(--border)',
                borderRadius: 'var(--r-md, 13px)',
                display: 'grid',
                gap: '0.75rem',
              }}
            >
              <h2 style={{ fontSize: '1.15rem', fontWeight: 700, margin: 0, color: 'var(--ink)' }}>
                2. Human Article Writer &amp; Publication Gate
              </h2>
              <input
                aria-label="Article slug"
                placeholder="url-slug (e.g. ai-grid-ratepayer-synthesis)"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
                style={{ padding: '0.55rem', borderRadius: 'var(--r-sm, 9px)', border: '1px solid var(--border-2)' }}
              />
              <input
                aria-label="Article headline"
                placeholder="Neutral, fact-grounded headline"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                style={{ padding: '0.55rem', borderRadius: 'var(--r-sm, 9px)', border: '1px solid var(--border-2)' }}
              />
              <input
                aria-label="Article summary"
                placeholder="Verified summary (>= 20 chars)"
                value={finalSummary}
                onChange={(e) => setFinalSummary(e.target.value)}
                style={{ padding: '0.55rem', borderRadius: 'var(--r-sm, 9px)', border: '1px solid var(--border-2)' }}
              />
              <textarea
                aria-label="Human finalized article body"
                rows={7}
                placeholder="Write and verify final unbiased article body (>= 120 chars required by database CHECK constraint before publication)..."
                value={finalBody}
                onChange={(e) => setFinalBody(e.target.value)}
                style={{ padding: '0.65rem', borderRadius: 'var(--r-sm, 9px)', border: '1px solid var(--border-2)', fontFamily: 'inherit' }}
              />
              <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => saveAndOptionallyPublish(false)}>
                  Save Private Draft
                </button>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => saveAndOptionallyPublish(true)}>
                  Approve &amp; Publish Article (CC-BY-4.0)
                </button>
              </div>
            </section>

            <section
              style={{
                padding: '1.2rem',
                background: 'var(--surface)',
                border: '1px solid var(--border)',
                borderRadius: 'var(--r-md, 13px)',
              }}
            >
              <h2 style={{ fontSize: '1.15rem', fontWeight: 700, margin: '0 0 0.75rem', color: 'var(--ink)' }}>
                3. Editorial Articles &amp; External Syndication ({articles.length})
              </h2>
              {articles.map((a) => (
                <div
                  key={a.id}
                  style={{
                    padding: '0.9rem',
                    marginBottom: '0.75rem',
                    border: '1px solid var(--border)',
                    borderRadius: 'var(--r-sm, 9px)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.75rem', flexWrap: 'wrap' }}>
                    <strong style={{ color: 'var(--ink)' }}>{a.title}</strong>
                    <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--primary-deep)' }}>
                      {a.status.toUpperCase()} · {a.license}
                    </span>
                  </div>
                  <p style={{ fontSize: '0.84rem', color: 'var(--ink-soft)', margin: '0.35rem 0 0.65rem' }}>
                    {a.final_summary}
                  </p>
                  {a.status === 'published' && (
                    <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
                      <Link href={`/news/articles/${a.slug}`} className="btn btn-ghost btn-sm">
                        View Public Article ↗
                      </Link>
                      <button
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => requestSyndication(a.id, 'press_packet')}
                      >
                        Syndication &amp; Press Kit
                      </button>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => requestSyndication(a.id, 'postiz')}
                      >
                        Stage Postiz Draft
                      </button>
                    </div>
                  )}
                  {packets[a.id] && (
                    <div style={{ marginTop: '0.75rem', display: 'grid', gap: '0.75rem' }}>
                      <div>
                        <strong style={{ display: 'block', fontSize: '0.78rem', marginBottom: '0.3rem', color: 'var(--ink)' }}>
                          Press Pitch Brief
                        </strong>
                        <pre
                          style={{
                            whiteSpace: 'pre-wrap',
                            fontSize: '0.78rem',
                            padding: '0.7rem',
                            margin: 0,
                            background: 'var(--surface-2)',
                            border: '1px solid var(--border)',
                            borderRadius: 'var(--r-sm, 9px)',
                            color: 'var(--ink)',
                          }}
                        >
                          {packets[a.id].pressPitchText}
                        </pre>
                      </div>
                      <div>
                        <strong style={{ display: 'block', fontSize: '0.78rem', marginBottom: '0.3rem', color: 'var(--ink)' }}>
                          Substack / Ghost HTML Export
                        </strong>
                        <pre
                          style={{
                            whiteSpace: 'pre-wrap',
                            fontSize: '0.74rem',
                            padding: '0.7rem',
                            margin: 0,
                            maxHeight: 200,
                            overflow: 'auto',
                            background: 'var(--surface-2)',
                            border: '1px solid var(--border)',
                            borderRadius: 'var(--r-sm, 9px)',
                            color: 'var(--ink)',
                          }}
                        >
                          {packets[a.id].substackGhostHtml}
                        </pre>
                      </div>
                      <div>
                        <strong style={{ display: 'block', fontSize: '0.78rem', marginBottom: '0.3rem', color: 'var(--ink)' }}>
                          Medium Canonical Markdown Export
                        </strong>
                        <pre
                          style={{
                            whiteSpace: 'pre-wrap',
                            fontSize: '0.74rem',
                            padding: '0.7rem',
                            margin: 0,
                            maxHeight: 200,
                            overflow: 'auto',
                            background: 'var(--surface-2)',
                            border: '1px solid var(--border)',
                            borderRadius: 'var(--r-sm, 9px)',
                            color: 'var(--ink)',
                          }}
                        >
                          {packets[a.id].mediumCanonicalMarkdown}
                        </pre>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
