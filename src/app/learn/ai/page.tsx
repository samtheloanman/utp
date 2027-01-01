import React from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import { AiLegislationExplorer } from '@/components/civic/AiLegislationExplorer';
import styles from '../learn.module.css';

export const metadata: Metadata = {
  title: 'AI Governance & Frontier Safety | Learn — Uniting the People',
  description:
    'Evidence-first explainer on frontier AI capabilities, labor transitions, and regulatory trade-offs.',
};

export default function LearnAiPage() {
  return (
    <main className={styles.shell}>
      <article className={styles.container}>
        <Link href="/learn" className={styles.backLink}>
          ← All explainers
        </Link>

        <header className={styles.hero}>
          <span className={styles.eyebrow}>Technology & Governance</span>
          <h1 className={styles.title}>AI Governance & Frontier Safety</h1>
          <p className={styles.lede}>
            General-purpose AI systems are scaling rapidly across software, healthcare, and
            research. Citizens and lawmakers are debating how to capture productivity gains
            while limiting systemic and labor-market risks.
          </p>
        </header>

        <section className={styles.section}>
          <span className={styles.sectionTag}>1 · Evidence</span>
          <h2 className={styles.sectionTitle}>What we know today</h2>
          <ul className={styles.list}>
            <li>
              Training compute for frontier models has grown orders of magnitude over the past
              five years, concentrating development among a small number of labs.
            </li>
            <li>
              Independent evaluations are still maturing: many capability and safety benchmarks
              are self-reported before public release.
            </li>
            <li>
              Exposure to automation is highest in routine cognitive and coding workflows,
              while adoption speeds vary sharply by sector and regulation.
            </li>
          </ul>
        </section>

        <section className={styles.section}>
          <span className={styles.sectionTag}>2 · Policy Trade-offs</span>
          <h2 className={styles.sectionTitle}>Competing approaches</h2>
          <div className={styles.tradeoffGrid}>
            <div className={styles.forBox}>
              <h3 className={styles.boxLabel}>Case for mandatory safety audits</h3>
              <p className={styles.body}>
                Pre-deployment third-party testing, compute thresholds, and incident reporting
                reduce catastrophic or bio/cyber misuse risks before models reach millions of
                users.
              </p>
            </div>
            <div className={styles.againstBox}>
              <h3 className={styles.boxLabel}>Case for lightweight, open innovation</h3>
              <p className={styles.body}>
                Heavy licensing can entrench incumbents, slow open-source scientific research,
                and push development into less transparent jurisdictions.
              </p>
            </div>
          </div>
        </section>

        <section className={styles.section}>
          <span className={styles.sectionTag}>3 · Community Sentiment</span>
          <h2 className={styles.sectionTitle}>Weigh in on UTP</h2>
          <p className={styles.body}>
            Community ballots on UTP measure off-chain public sentiment across global and
            local perspectives.
          </p>
          <div className={styles.ctaRow}>
            <Link href="/" className="btn btn-primary btn-sm">
              Vote on AI ballots
            </Link>
            <Link href="/debates" className="btn btn-ghost btn-sm">
              Watch curated AI debates
            </Link>
          </div>
        </section>

        <AiLegislationExplorer />
      </article>
    </main>
  );
}
