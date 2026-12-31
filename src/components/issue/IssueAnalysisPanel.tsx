'use client';

import React, { useState } from 'react';
import { Icon } from '@/components/ui/icons';
import { DataStatusBadge } from '@/components/ui/DataStatusBadge';
import type { IssueAnalysis } from '@/lib/civic/issueAnalysis';

interface IssueAnalysisPanelProps {
  issueId: string;
  title: string;
  description?: string | null;
  initialAnalysis: IssueAnalysis;
  isSample?: boolean;
  allowRefresh?: boolean;
}

export function IssueAnalysisPanel({
  issueId,
  title,
  description,
  initialAnalysis,
  isSample = false,
  allowRefresh = true,
}: IssueAnalysisPanelProps) {
  const [analysis, setAnalysis] = useState<IssueAnalysis>(initialAnalysis);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshNote, setRefreshNote] = useState<string | null>(null);

  async function handleRefresh() {
    setRefreshing(true);
    setRefreshNote(null);
    try {
      const res = await fetch('/api/issue/analysis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          issueId,
          title,
          description: description ?? undefined,
          refresh: true,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { analysis?: IssueAnalysis; source?: string };
        if (data.analysis) {
          setAnalysis(data.analysis);
          setRefreshNote(
            data.source === 'ai'
              ? 'Refreshed with live AI analysis.'
              : 'Showing grounded context (live AI unavailable).',
          );
        }
      } else {
        setRefreshNote('Could not refresh analysis right now.');
      }
    } catch {
      setRefreshNote('Could not refresh analysis right now.');
    } finally {
      setRefreshing(false);
    }
  }

  return (
    <div className="panel panel-pad">
      <div className="digest-head" style={{ flexWrap: 'wrap', gap: 10 }}>
        <span className="digest-badge"><Icon name="spark" size={16} stroke={1.8} /></span>
        <div>
          <h3 className="panel-title">AI Citizen Digest &amp; Bias Check</h3>
          <p className="panel-sub">Neutral, citation-grounded context — pre-loaded for instant reading</p>
        </div>
        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 8 }}>
          {isSample && <DataStatusBadge status="sample" />}
          {allowRefresh && (
            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              style={{
                padding: '6px 10px',
                borderRadius: 8,
                border: '1px solid var(--border, #E1EAEC)',
                background: 'var(--surface, #fff)',
                color: 'var(--ink, #082A33)',
                fontSize: '0.8rem',
                fontWeight: 600,
                cursor: refreshing ? 'wait' : 'pointer',
              }}
            >
              {refreshing ? 'Refreshing…' : 'Refresh AI'}
            </button>
          )}
        </div>
      </div>

      {refreshNote && (
        <p role="status" style={{ fontSize: '0.8rem', color: 'var(--muted, #5E7A82)', margin: '6px 0 10px' }}>
          {refreshNote}
        </p>
      )}

      <div className="digest-tldr">
        <span className="tldr-tag">Context</span>
        <span>{analysis.summary}</span>
      </div>

      {analysis.keyPoints.length > 0 && (
        <div style={{ marginTop: 16 }}>
          <h4 style={{ fontSize: '0.92rem', fontWeight: 700, marginBottom: 8, color: 'var(--ink, #082A33)' }}>
            Key Points
          </h4>
          <ul style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 6, fontSize: '0.9rem', color: 'var(--ink-soft, #2A4750)' }}>
            {analysis.keyPoints.map((pt, i) => (
              <li key={i}>{pt}</li>
            ))}
          </ul>
        </div>
      )}

      <div
        style={{
          marginTop: 16,
          padding: '12px 14px',
          borderRadius: 'var(--r-sm, 9px)',
          background: 'var(--primary-soft, #E2F3F7)',
          border: '1px solid var(--border, #E1EAEC)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, fontSize: '0.88rem', color: 'var(--ink, #082A33)' }}>
          <Icon name="shield" size={14} stroke={2} />
          <span>Bias / Framing Check: {analysis.biasCheck.framing}</span>
        </div>
        <p style={{ margin: '6px 0 8px', fontSize: '0.86rem', color: 'var(--ink-soft, #2A4750)' }}>
          {analysis.biasCheck.neutralSummary}
        </p>
        {analysis.biasCheck.watchouts.length > 0 && (
          <ul style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 4, fontSize: '0.82rem', color: 'var(--muted, #5E7A82)' }}>
            {analysis.biasCheck.watchouts.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        )}
      </div>

      {(analysis.argsFor.length > 0 || analysis.argsAgainst.length > 0) && (
        <div className="debate-cols" style={{ marginTop: 16 }}>
          <div className="debate-col for">
            <h4><Icon name="up" size={15} stroke={2.4} /> Arguments For</h4>
            {analysis.argsFor.length === 0 ? (
              <p className="panel-sub">No sourced arguments indexed yet.</p>
            ) : (
              analysis.argsFor.map((a, i) => (
                <div className="arg" key={i}>
                  <span className="marker">{i + 1}</span>
                  <span>
                    {a.t}{' '}
                    {a.url ? (
                      <a
                        className="cite"
                        href={a.url}
                        target="_blank"
                        rel="nofollow noopener noreferrer"
                        title={'Source: ' + a.cite}
                      >
                        <Icon name="external" size={11} stroke={2} />
                        {a.cite}
                      </a>
                    ) : (
                      <span className="cite" title={'Source: ' + a.cite}>
                        <Icon name="external" size={11} stroke={2} />
                        {a.cite}
                      </span>
                    )}
                  </span>
                </div>
              ))
            )}
          </div>
          <div className="debate-col against">
            <h4><Icon name="down" size={15} stroke={2.4} /> Arguments Against</h4>
            {analysis.argsAgainst.length === 0 ? (
              <p className="panel-sub">No sourced arguments indexed yet.</p>
            ) : (
              analysis.argsAgainst.map((a, i) => (
                <div className="arg" key={i}>
                  <span className="marker">{i + 1}</span>
                  <span>
                    {a.t}{' '}
                    {a.url ? (
                      <a
                        className="cite"
                        href={a.url}
                        target="_blank"
                        rel="nofollow noopener noreferrer"
                        title={'Source: ' + a.cite}
                      >
                        <Icon name="external" size={11} stroke={2} />
                        {a.cite}
                      </a>
                    ) : (
                      <span className="cite" title={'Source: ' + a.cite}>
                        <Icon name="external" size={11} stroke={2} />
                        {a.cite}
                      </span>
                    )}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {analysis.sources.length > 0 && (
        <div style={{ marginTop: 16 }}>
          <h4 style={{ fontSize: '0.88rem', fontWeight: 700, marginBottom: 8, color: 'var(--ink, #082A33)' }}>
            Citations &amp; Primary Sources
          </h4>
          <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: 6 }}>
            {analysis.sources.map((s, i) => (
              <li key={i} style={{ fontSize: '0.85rem' }}>
                <a
                  href={s.url}
                  target="_blank"
                  rel="nofollow noopener noreferrer"
                  style={{ color: 'var(--primary-deep, #0E7C96)', textDecoration: 'underline', fontWeight: 600 }}
                >
                  {s.name}
                </a>
                {s.meta ? <span style={{ color: 'var(--muted, #5E7A82)' }}> · {s.meta}</span> : null}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="digest-foot">
        <span className="conf-pill">
          <Icon name="shield" size={14} stroke={1.9} /> Grounding confidence
          <span className="conf-track"><i style={{ width: Math.round(analysis.confidence * 100) + '%' }} /></span>
          <span className="mono">{Math.round(analysis.confidence * 100)}%</span>
        </span>
        <span className="digest-note">External primary sources open in a new tab with nofollow.</span>
      </div>
    </div>
  );
}
