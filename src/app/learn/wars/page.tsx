import React from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import styles from '../learn.module.css';

export const metadata: Metadata = {
  title: 'Global Conflicts & Escalation | Learn — Uniting the People',
  description:
    'Evidence-first explainer on active conflicts, humanitarian impact, deterrence, and diplomacy.',
};

export default function LearnWarsPage() {
  return (
    <main className={styles.shell}>
      <article className={styles.container}>
        <Link href="/learn" className={styles.backLink}>
          ← All explainers
        </Link>

        <header className={styles.hero}>
          <span className={styles.eyebrow}>Peace & Foreign Policy</span>
          <h1 className={styles.title}>Global Conflicts & Escalation</h1>
          <p className={styles.lede}>
            Armed conflicts carry devastating human costs first and foremost, while also
            reshaping displacement, food security, energy markets, and international law.
          </p>
        </header>

        <section className={styles.section}>
          <span className={styles.sectionTag}>1 · Evidence</span>
          <h2 className={styles.sectionTitle}>Humanitarian & global context</h2>
          <ul className={styles.list}>
            <li>
              UN agencies report record global forced displacement driven by protracted conflicts
              across multiple regions.
            </li>
            <li>
              Modern conflicts increasingly involve drones, cyber operations, and proxy networks
              that raise the risk of miscalculation and spillover.
            </li>
            <li>
              Maritime chokepoints and agricultural corridors mean regional wars quickly affect
              food and energy prices for non-belligerent nations.
            </li>
          </ul>
        </section>

        <section className={styles.section}>
          <span className={styles.sectionTag}>2 · Policy Trade-offs</span>
          <h2 className={styles.sectionTitle}>Competing approaches</h2>
          <div className={styles.tradeoffGrid}>
            <div className={styles.forBox}>
              <h3 className={styles.boxLabel}>Deterrence & security guarantees</h3>
              <p className={styles.body}>
                Proponents argue credible defense commitments and accountability for border
                violations deter wider aggression and protect democratic sovereignty.
              </p>
            </div>
            <div className={styles.againstBox}>
              <h3 className={styles.boxLabel}>De-escalation & diplomatic off-ramps</h3>
              <p className={styles.body}>
                Proponents emphasize ceasefires, humanitarian corridors, and negotiated
                settlements to halt civilian casualties and reduce nuclear or regional
                escalation risks.
              </p>
            </div>
          </div>
        </section>

        <section className={styles.section}>
          <span className={styles.sectionTag}>3 · Community Sentiment</span>
          <h2 className={styles.sectionTitle}>Weigh in on UTP</h2>
          <p className={styles.body}>
            UTP ballots let global, in-country, and displaced/diaspora perspectives record
            off-chain sentiment side by side.
          </p>
          <div className={styles.ctaRow}>
            <Link href="/" className="btn btn-primary btn-sm">
              Vote on Peace & Security ballots
            </Link>
            <Link href="/debates" className="btn btn-ghost btn-sm">
              Watch curated foreign policy debates
            </Link>
          </div>
        </section>
      </article>
    </main>
  );
}
