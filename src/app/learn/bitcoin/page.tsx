import React from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import { BitcoinAutoresearchClient } from '@/components/civic/BitcoinAutoresearchClient';
import styles from '../learn.module.css';

export const metadata: Metadata = {
  title: 'Bitcoin Layer-2, Post-Quantum Encryption & AutoResearch | Uniting the People',
  description:
    'Rootstock Chain 31 deployment ledger, NIST FIPS 204/205 post-quantum migration diagnostic, and frontier hash-power verification evaluator.',
};

export default function LearnBitcoinPage() {
  return (
    <main className={styles.shell}>
      <article className={styles.container} style={{ maxWidth: 960 }}>
        <Link href="/learn" className={styles.backLink}>
          ← All explainers
        </Link>

        <header className={styles.hero}>
          <span className={styles.eyebrow}>Bitcoin Layer-2 · Post-Quantum &amp; Verification</span>
          <h1 className={styles.title}>
            Bitcoin Layer-2, Post-Quantum Encryption &amp; Hash-Power Resilience
          </h1>
          <p className={styles.lede}>
            How Uniting the People anchors civic integrity on Rootstock (Bitcoin merge-mined Layer 2)
            today while preparing crypto-agile hybrid post-quantum signatures (NIST FIPS 204/205) and
            succinct validity verification against long-term hash-rate and quantum risks.
          </p>
        </header>

        <BitcoinAutoresearchClient />
      </article>
    </main>
  );
}
