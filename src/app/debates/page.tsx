import React from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import { DebateArenaClient } from '@/components/civic/DebateArenaClient';
import { CURATED_TALKS, type CuratedTalk } from './data';
import styles from './debates.module.css';

export const metadata: Metadata = {
  title: 'Debates — Curated Expert Talks | Uniting the People',
  description:
    'Public expert talks labeled by perspective and linked directly to active UTP ballots.',
};

const TOPICS: ReadonlyArray<{ name: CuratedTalk['topic']; explainerHref: string }> = [
  { name: 'AI Governance', explainerHref: '/learn/ai' },
  { name: 'Cost of Living', explainerHref: '/learn/cost-of-living' },
  { name: 'Global Conflicts', explainerHref: '/learn/wars' },
];

function sideClassName(side: CuratedTalk['side']): string {
  if (side === 'for') return styles.sideFor;
  if (side === 'against') return styles.sideAgainst;
  return styles.sideSynthesis;
}

export default function DebatesPage() {
  return (
    <main className={styles.shell}>
      <div className={styles.container}>
        <Link href="/" className={styles.backLink}>
          ← Back to ballots
        </Link>

        <header className={styles.hero}>
          <span className={styles.eyebrow}>Curated Expert Debates &amp; Civic Debate Floor</span>
          <h1 className={styles.title}>Hear the strongest case on each side</h1>
          <p className={styles.lede}>
            Host structured policy debates with mandatory primary citations, measure before-and-after
            persuasion shifts, and explore curated public talks paired with off-chain sentiment ballots.
          </p>
        </header>

        <DebateArenaClient />

        {TOPICS.map((topic) => {
          const talks = CURATED_TALKS.filter((t) => t.topic === topic.name);
          return (
            <section key={topic.name} className={styles.topicGroup} aria-label={topic.name}>
              <div className={styles.topicHeader}>
                <h2 className={styles.topicTitle}>{topic.name}</h2>
                <Link href={topic.explainerHref} className={styles.topicLink}>
                  Read explainer →
                </Link>
              </div>

              <div className={styles.grid}>
                {talks.map((talk) => (
                  <article key={talk.id} className={styles.card}>
                    <div className={styles.badgeRow}>
                      <span className={sideClassName(talk.side)}>{talk.sideLabel}</span>
                      <span className={`${styles.duration} mono`}>
                        {talk.format}
                      </span>
                    </div>

                    <h3 className={styles.talkTitle}>{talk.title}</h3>
                    <p className={styles.speaker}>
                      {talk.speaker} — {talk.affiliation}
                    </p>
                    <p className={styles.summary}>{talk.summary}</p>

                    <div className={styles.actions}>
                      <a
                        href={talk.searchUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-ghost btn-sm"
                      >
                        Search public talks ↗
                      </a>
                      <Link href={talk.ballotHref} className="btn btn-primary btn-sm">
                        {talk.ballotLabel}
                      </Link>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </main>
  );
}
