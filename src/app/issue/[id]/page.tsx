'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { AnonymousOpinionBox } from '@/components/ballot/AnonymousOpinionBox';
import { ISSUES, Issue, makeActivity } from '@/lib/data';
import { scaleMeta, SentimentBar, TrendChart, TopBar, fmt } from '@/components/ui/Shared';
import { Icon, Flag } from '@/components/ui/icons';
import { VotePanel } from '@/components/issue/VotePanel';
import { DataStatusBadge } from '@/components/ui/DataStatusBadge';
import { BallotDetail } from '@/components/issue/BallotDetail';
import { ShareButton } from '@/components/share/ShareButton';
import { IssueAnalysisPanel } from '@/components/issue/IssueAnalysisPanel';
import { CivicChatPanel } from '@/components/chat/CivicChatPanel';
import { getSeededIssueAnalysis } from '@/lib/civic/issueAnalysis';
import type { StoryCoverage } from '@/lib/stories/types';
import { GroundCoverageRail, GroundLeftRail, GroundLensExcerpts } from '@/components/news/GroundDetailShell';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function SourcesWidget({ issue }: { issue: Issue }) {
  const seeded = getSeededIssueAnalysis(issue);
  return (
    <div className="gn-card">
      <h2 className="gn-card-title">Source Registry</h2>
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
          <span className="health" title={s.health || 'Healthy'}>
            <span className="hdot" style={{ background: (s.health || 'Healthy') === 'Healthy' ? 'var(--for)' : 'var(--accent)' }} />
            {s.health || 'Healthy'}
          </span>
        </a>
      ))}
    </div>
  );
}

function ActivityWidget({ issue }: { issue: Issue }) {
  const [acts, setActs] = useState<{ name: string; v: string; verb: string; time: string }[]>([]);

  useEffect(() => {
    setActs(makeActivity(issue));
  }, [issue]);

  const ico: Record<string, string> = { for: 'up', against: 'down', unsure: 'question' };
  if (acts.length === 0) return null;

  return (
    <div className="gn-card">
      <h2 className="gn-card-title">{issue.isSample ? 'Sample activity' : 'Recent activity'}</h2>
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
  return UUID_RE.test(id ?? '') ? <BallotDetail id={id} /> : <DetailView />;
}

function DetailView() {
  const params = useParams();
  const router = useRouter();
  const id = params?.id as string;

  const issue = ISSUES.find((i) => i.id === id);

  useEffect(() => {
    const r = document.documentElement;
    r.setAttribute('data-palette', 'civic');
    r.setAttribute('data-density', 'comfortable');
    r.setAttribute('data-display', 'grotesk');
  }, []);

  const seededAnalysis = useMemo(() => (issue ? getSeededIssueAnalysis(issue) : null), [issue]);

  const sampleCoverage = useMemo<StoryCoverage>(() => {
    if (!issue || !seededAnalysis) {
      return {
        totalSources: 0,
        countsByLens: { left: 0, center: 0, right: 0, independent: 0 },
        outletsByLens: { left: [], center: [], right: [], independent: [] },
        rawExcerptsByLens: { left: [], center: [], right: [], independent: [] },
        isBlindspot: false,
      };
    }
    const primaryUrl = seededAnalysis.sources[0]?.url ?? 'https://www.congress.gov';
    const secondaryUrl = seededAnalysis.sources[1]?.url ?? primaryUrl;
    return {
      totalSources: seededAnalysis.sources.length,
      countsByLens: {
        left: issue.argsFor.length > 0 ? 1 : 0,
        center: 1,
        right: issue.argsAgainst.length > 0 ? 1 : 0,
        independent: 0,
      },
      outletsByLens: {
        left: issue.argsFor.length > 0
          ? [{ name: issue.argsFor[0].cite, domain: 'public-record', url: primaryUrl, lens: 'left_independent', ownerType: 'nonprofit_independent' }]
          : [],
        center: seededAnalysis.sources[0]
          ? [{ name: seededAnalysis.sources[0].name, domain: 'public-record', url: primaryUrl, lens: 'center_investigative', ownerType: 'nonprofit_independent' }]
          : [],
        right: issue.argsAgainst.length > 0
          ? [{ name: issue.argsAgainst[0].cite, domain: 'public-record', url: secondaryUrl, lens: 'right_independent', ownerType: 'nonprofit_independent' }]
          : [],
        independent: [],
      },
      rawExcerptsByLens: {
        left: issue.argsFor.map((a) => ({ outlet: a.cite, url: primaryUrl, excerpt: a.t })),
        center: [{ outlet: seededAnalysis.sources[0]?.name ?? 'Primary Brief', url: primaryUrl, excerpt: issue.tldr }],
        right: issue.argsAgainst.map((a) => ({ outlet: a.cite, url: secondaryUrl, excerpt: a.t })),
        independent: [],
      },
      isBlindspot: false,
    };
  }, [issue, seededAnalysis]);

  if (!issue || !seededAnalysis) {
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
  const delta = issue.deltaWeek;

  return (
    <div className="app">
      <TopBar onHome={() => router.push('/')} />

      <div className="gn-three-col">
        <GroundLeftRail />

        <main className="gn-center-col">
          <div className="gn-meta-bar">
            <div className="gn-meta-text">
              <span className="mchip" style={{ background: 'var(--primary-soft)', color: 'var(--primary-deep)', border: '1px solid var(--border)' }}>
                <Icon name={sm.ico} size={12} stroke={2} /> {sm.label}
              </span>
              <span aria-hidden="true">•</span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <Flag cc={issue.cc || undefined} size={15} /> {issue.region}
              </span>
              {issue.billNo && (
                <>
                  <span aria-hidden="true">•</span>
                  <span className="mono">{issue.billNo}</span>
                </>
              )}
              {issue.isSample && (
                <>
                  <span aria-hidden="true">•</span>
                  <DataStatusBadge status="sample" />
                </>
              )}
            </div>
            <div className="gn-action-icons">
              <ShareButton issueId={issue.id} title={issue.question} />
            </div>
          </div>

          <h1 className="gn-story-h1">{issue.question}</h1>

          <GroundLensExcerpts
            coverage={sampleCoverage}
            contextTitle={issue.question}
            provenanceNote={issue.isSample ? 'Sample figures — illustrative only' : 'Cited policy brief'}
          />

          <div className="panel panel-pad" style={{ marginTop: 18 }}>
            <div className="senthead">
              <span className="num">{issue.for}<span className="num-sym">%</span></span>
              <span className="cap">
                <b>lean toward For</b>
                <span className={delta >= 0 ? 'trend-up' : 'trend-down'}>
                  <Icon name={delta >= 0 ? 'trending' : 'down'} size={14} stroke={2.2} /> {Math.abs(delta)} pts this week
                </span>
              </span>
            </div>
            <TrendChart data={issue.history} />
            <div className="chart-legend">
              <span className="lg"><span className="sw" style={{ background: 'var(--for)' }} /> Share voting For over time</span>
              <span className="lg" style={{ marginLeft: 'auto' }}>
                <Icon name="clock" size={13} stroke={1.9} />{' '}
                {issue.isSample ? 'Sample figures — illustrative only' : issue.deadline}
              </span>
            </div>
          </div>

          <div className="panel panel-pad" style={{ marginTop: 18 }}>
            <h3 className="panel-title">Where people stand</h3>
            <p className="panel-sub">
              {issue.isSample ? 'Sample figures — illustrative only' : `${fmt(issue.voices)} total voices so far`}
            </p>
            <SentimentBar issue={issue} />
          </div>

          <div style={{ marginTop: 18 }}>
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
        </main>

        <GroundCoverageRail coverage={sampleCoverage}>
          <VotePanel issue={issue} />
          <AnonymousOpinionBox ballotKey={issue.id} />
          <SourcesWidget issue={issue} />
          <ActivityWidget issue={issue} />
        </GroundCoverageRail>
      </div>
    </div>
  );
}
