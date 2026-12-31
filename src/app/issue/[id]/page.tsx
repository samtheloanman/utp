'use client';

import React, { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { AnonymousOpinionBox } from '@/components/ballot/AnonymousOpinionBox';
import { ISSUES, Issue, makeActivity } from '@/lib/data';
import { scaleMeta, Media, SentimentBar, TrendChart, TopBar, fmt } from '@/components/ui/Shared';
import { Icon, Flag } from '@/components/ui/icons';
import { VotePanel } from '@/components/issue/VotePanel';
import { DataStatusBadge } from '@/components/ui/DataStatusBadge';
import { BallotDetail } from '@/components/issue/BallotDetail';
import { ShareButton } from '@/components/share/ShareButton';
import { IssueAnalysisPanel } from '@/components/issue/IssueAnalysisPanel';
import { CivicChatPanel } from '@/components/chat/CivicChatPanel';
import { getSeededIssueAnalysis } from '@/lib/civic/issueAnalysis';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function SourcesWidget({ issue }: { issue: Issue }) {
  const seeded = getSeededIssueAnalysis(issue);
  return (
    <div className="widget">
      <h4 className="widget-title"><Icon name="shield" size={13} stroke={2} /> Source Registry</h4>
      {seeded.sources.map((s, i) => (
        <a
          className="source"
          key={i}
          href={s.url}
          target="_blank"
          rel="nofollow noopener noreferrer"
          style={{ textDecoration: 'none', color: 'inherit' }}
        >
          <span className="favd"><Icon name={s.ico || 'doc'} size={17} stroke={1.8} /></span>
          <span className="sbody">
            <div className="sname">{s.name}</div>
            <div className="smeta">{s.meta}</div>
          </span>
          <span className="health" title={s.health || 'Healthy'}><span className="hdot" style={{ background: (s.health || 'Healthy') === 'Healthy' ? 'var(--for)' : 'var(--accent)' }} />{s.health || 'Healthy'}</span>
        </a>
      ))}
    </div>
  );
}

function RelatedWidget({ issues, onOpen }: { issues: Issue[], onOpen: (id: string) => void }) {
  return (
    <div className="widget">
      <h4 className="widget-title"><Icon name="layers" size={13} stroke={2} /> Related issues</h4>
      <div className="related">
        {issues.map(r => (
          <div className="rel" key={r.id} onClick={() => onOpen(r.id)}>
            <span className="rel-thumb"><Flag cc={r.cc || undefined} size={20} /></span>
            <span className="rq">{r.question}</span>
            <span className="rpct">{r.for}%</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function ActivityWidget({ issue }: { issue: Issue }) {
  const [acts, setActs] = useState<{ name: string, v: string, verb: string, time: string }[]>([]);
  
  useEffect(() => {
    setActs(makeActivity(issue));
  }, [issue]);

  const ico: Record<string, string> = { for: 'up', against: 'down', unsure: 'question' };
  
  if (acts.length === 0) return null;

  return (
    <div className="widget">
      <h4 className="widget-title"><span className="live-dot" /> {issue.isSample ? "Sample activity" : "Live activity"}</h4>
      {acts.map((a, i) => (
        <div className="act" key={i}>
          <span className={'adot a-' + a.v}><Icon name={ico[a.v]} size={13} stroke={2.4} /></span>
          <span><b>{a.name}</b> {a.verb}</span>
          <span className="atime">{a.time}</span>
        </div>
      ))}
    </div>
  );
}

export default function IssuePage() {
  const params = useParams();
  const id = params?.id as string;
  // Live ballots have UUID ids; the older sample issues use short slugs.
  return UUID_RE.test(id ?? '') ? <BallotDetail id={id} /> : <DetailView />;
}

function DetailView() {
  const params = useParams();
  const router = useRouter();
  const id = params?.id as string;
  
  const issue = ISSUES.find(i => i.id === id);

  useEffect(() => {
    const r = document.documentElement;
    r.setAttribute('data-palette', 'civic');
    r.setAttribute('data-density', 'comfortable');
    r.setAttribute('data-display', 'grotesk');
  }, []);

  if (!issue) {
    return (
      <div className="app">
        <TopBar onHome={() => router.push('/')} />
        <div className="wrap empty">
          <p>Issue not found.</p>
        </div>
      </div>
    );
  }

  const sm = scaleMeta(issue.scale);
  const seededAnalysis = getSeededIssueAnalysis(issue);
  
  const related = ISSUES.filter(i => i.id !== issue.id && (i.category === issue.category || i.scale === issue.scale)).slice(0, 4);
  const delta = issue.deltaWeek;

  return (
    <div className="app">
      <TopBar onHome={() => router.push('/')} />
      
      <div className="detail">
        {/* hero banner with photo */}
        <div className="dhero">
          <Media id={issue.img} cat={issue.category} ratio="auto">
            <div className="dhero-inner">
              <a className="backlink" onClick={() => router.push('/')}><Icon name="arrowLeft" size={16} stroke={2} /> All issues</a>
              <div className="dhero-chips">
                <span className="mchip solid"><Icon name={sm.ico} size={13} stroke={2} />{sm.label}</span>
                <span className="mchip solid"><Icon name={issue.category} size={13} stroke={2} />{issue.category}</span>
                <span className="mchip solid"><Flag cc={issue.cc || undefined} size={15} />{issue.region}</span>
                {issue.scope && <span className="mchip solid"><Icon name="doc" size={13} stroke={2} />{issue.scope}</span>}
                {issue.isSample && <span className="mchip solid"><DataStatusBadge status="sample" /></span>}
              </div>
              <h1 className="dtitle">{issue.question}</h1>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginTop: 8 }}>
                {issue.billNo && <div className="dbill mono">{issue.billNo}</div>}
                <ShareButton issueId={issue.id} title={issue.question} />
              </div>
            </div>
          </Media>
        </div>

        <div className="dmeta">
          <div className="m"><span className="k">{issue.isSample ? 'Sample voices' : 'Voices'}</span><span className="v">{fmt(issue.voices)}</span></div>
          <div className="m"><span className="k">Lean For</span><span className="v" style={{ color: 'var(--for)' }}>{issue.for}%</span></div>
          <div className="m"><span className="k">7-day shift</span><span className={'v ' + (delta >= 0 ? 'trend-up' : 'trend-down')}><Icon name={delta >= 0 ? 'up' : 'down'} size={14} stroke={2.4} />{Math.abs(delta)} pts</span></div>
          <div className="m"><span className="k">Status</span><span className="v vstatus">{issue.isSample ? 'Sample' : issue.deadline}</span></div>
        </div>

        <div className="detail-grid">
          <div className="detail-main">
            <div className="panel panel-pad">
              <div className="senthead">
                <span className="num">{issue.for}<span className="num-sym">%</span></span>
                <span className="cap">
                  <b>lean toward For</b>
                  <span className={delta >= 0 ? 'trend-up' : 'trend-down'}><Icon name={delta >= 0 ? 'trending' : 'down'} size={14} stroke={2.2} /> {Math.abs(delta)} pts this week</span>
                </span>
              </div>
              <TrendChart data={issue.history} />
              <div className="chart-legend">
                <span className="lg"><span className="sw" style={{ background: 'var(--for)' }} /> Share voting For over time</span>
                <span className="lg" style={{ marginLeft: 'auto' }}><Icon name="clock" size={13} stroke={1.9} /> {issue.isSample ? 'Sample figures — illustrative only' : 'Updated continuously'}</span>
              </div>
            </div>

            <div className="panel panel-pad" style={{ marginTop: 20 }}>
              <h3 className="panel-title">Where people stand</h3>
              <p className="panel-sub">{issue.isSample ? 'Sample figures — illustrative only' : `${fmt(issue.voices)} verified voices so far`}</p>
              <SentimentBar issue={issue} />
            </div>

            <div style={{ marginTop: 20 }}>
              <IssueAnalysisPanel
                issueId={issue.id}
                title={issue.question}
                description={issue.tldr}
                initialAnalysis={seededAnalysis}
                isSample={Boolean(issue.isSample)}
              />
            </div>

            <CivicChatPanel
              context={{
                issueId: issue.id,
                title: issue.question,
                summary: seededAnalysis.summary,
                sources: seededAnalysis.sources.map((s) => ({ name: s.name, url: s.url })),
              }}
            />
          </div>

          <aside className="detail-side">
            <VotePanel issue={issue} />
            <AnonymousOpinionBox ballotKey={issue.id} />
            <SourcesWidget issue={issue} />
            <ActivityWidget issue={issue} />
            <RelatedWidget issues={related} onOpen={(id) => router.push('/issue/' + id)} />
          </aside>
        </div>
      </div>
    </div>
  );
}
