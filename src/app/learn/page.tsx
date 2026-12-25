import React from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import styles from './learn.module.css';

export const metadata: Metadata = {
  title: 'Learn — Civic Explainers | Uniting the People',
  description:
    'Plain-language, evidence-first explainers on AI governance, cost of living, and global conflicts.',
};

const EXPLAINERS = [
  {
    href: '/learn/ai',
    category: 'Technology & Governance',
    title: 'AI Governance & Frontier Safety',
    summary:
      'Full breakdown of existing AI laws (EU AI Act, US NIST & State Statutes, CoE CETS 225, OECD, China CAC), cross-jurisdiction relationships, and Citizen Blueprint.',
    readTime: '6 min read',
  },
  {
    href: '/learn/bitcoin',
    category: 'Bitcoin L2 & Post-Quantum Cryptography',
    title: 'Bitcoin Layer-2, Post-Quantum Encryption & Hash-Power Resilience',
    summary:
      'Rootstock Chain 31 deployment status, NIST FIPS 204/205 post-quantum migration, UTXO Shor diagnostic, and AutoResearch verification comparator.',
    readTime: '6 min read',
  },
  {
    href: '/learn/cost-of-living',
    category: 'Economy & Housing',
    title: 'Cost of Living & Affordability',
    summary:
      'Why housing, groceries, and healthcare outpaced wages in many regions, and how supply-side vs. direct-relief policies compare.',
    readTime: '4 min read',
  },
  {
    href: '/learn/wars',
    category: 'Peace & Foreign Policy',
    title: 'Global Conflicts & Escalation',
    summary:
      'How regional wars affect civilians, energy, and food supply chains, and the competing arguments around deterrence and diplomacy.',
    readTime: '4 min read',
  },
] as const;

export default function LearnIndexPage() {
  return (
    <main className={styles.shell}>
      <div className={styles.container}>
        <Link href="/" className={styles.backLink}>
          ← Back to ballots
        </Link>

        <header className={styles.hero}>
          <span className={styles.eyebrow}>Civic Explainers</span>
          <h1 className={styles.title}>Understand the issue before you vote</h1>
          <p className={styles.lede}>
            Short, non-partisan primers that separate established evidence from policy
            trade-offs. Every explainer links directly to active community ballots and curated
            expert debates.
          </p>
        </header>

        <section className={styles.grid} aria-label="Explainer topics">
          {EXPLAINERS.map((item) => (
            <Link key={item.href} href={item.href} className={styles.card}>
              <span className={styles.sectionTag}>{item.category}</span>
              <h2 className={styles.cardTitle}>{item.title}</h2>
              <p className={styles.cardSummary}>{item.summary}</p>
              <span className={styles.cardMeta}>{item.readTime} →</span>
            </Link>
          ))}
        </section>
      </div>
    </main>
  );
}
