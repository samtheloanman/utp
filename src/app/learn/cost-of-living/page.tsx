import React from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import styles from '../learn.module.css';

export const metadata: Metadata = {
  title: 'Cost of Living & Affordability | Learn — Uniting the People',
  description:
    'Evidence-first explainer on housing supply, inflation drivers, and household affordability.',
};

export default function LearnCostOfLivingPage() {
  return (
    <main className={styles.shell}>
      <article className={styles.container}>
        <Link href="/learn" className={styles.backLink}>
          ← All explainers
        </Link>

        <header className={styles.hero}>
          <span className={styles.eyebrow}>Economy & Housing</span>
          <h1 className={styles.title}>Cost of Living & Affordability</h1>
          <p className={styles.lede}>
            Even when headline inflation cools, cumulative price increases in housing,
            childcare, food, and healthcare continue to squeeze household budgets worldwide.
          </p>
        </header>

        <section className={styles.section}>
          <span className={styles.sectionTag}>1 · Evidence</span>
          <h2 className={styles.sectionTitle}>Key drivers</h2>
          <ul className={styles.list}>
            <li>
              Housing is the single largest household expense; chronic underbuilding in high-job
              metros has pushed rent-to-income ratios to multi-decade highs.
            </li>
            <li>
              Energy and food prices are sensitive to global supply shocks, extreme weather, and
              shipping disruptions.
            </li>
            <li>
              Real wage gains have been uneven across income brackets, leaving lower- and
              middle-income households more exposed to essentials inflation.
            </li>
          </ul>
        </section>

        <section className={styles.section}>
          <span className={styles.sectionTag}>2 · Policy Trade-offs</span>
          <h2 className={styles.sectionTitle}>Competing approaches</h2>
          <div className={styles.tradeoffGrid}>
            <div className={styles.forBox}>
              <h3 className={styles.boxLabel}>Supply expansion & zoning reform</h3>
              <p className={styles.body}>
                Streamlining permitting, allowing denser housing near transit, and expanding
                energy capacity lowers structural costs over time without adding demand-side
                inflation.
              </p>
            </div>
            <div className={styles.againstBox}>
              <h3 className={styles.boxLabel}>Targeted relief & price guardrails</h3>
              <p className={styles.body}>
                Rent stabilization, childcare subsidies, and tax credits protect vulnerable
                households immediately, though critics warn poorly designed caps can deter new
                supply.
              </p>
            </div>
          </div>
        </section>

        <section className={styles.section}>
          <span className={styles.sectionTag}>3 · Community Sentiment</span>
          <h2 className={styles.sectionTitle}>Weigh in on UTP</h2>
          <p className={styles.body}>
            Compare how global and local voters prioritize housing, wages, and inflation relief
            on live off-chain sentiment ballots.
          </p>
          <div className={styles.ctaRow}>
            <Link href="/" className="btn btn-primary btn-sm">
              Vote on Cost of Living ballots
            </Link>
            <Link href="/debates" className="btn btn-ghost btn-sm">
              Watch curated economy debates
            </Link>
          </div>
        </section>
      </article>
    </main>
  );
}
