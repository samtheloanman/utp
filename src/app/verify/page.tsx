import React, { Suspense } from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import { VerifyClient } from './VerifyClient';
import styles from './verify.module.css';

export const metadata: Metadata = {
  title: 'Verify — Public Receipt & Chain Audit | Uniting the People',
  description:
    'Independently audit any UTP ballot hash chain, vote tallies, and post-quantum on-chain anchor status.',
};

export default function VerifyPage() {
  return (
    <main className={styles.shell}>
      <div className={styles.container}>
        <Link href="/" className={styles.backLink}>
          ← Back to ballots
        </Link>

        <header className={styles.hero}>
          <span className={styles.eyebrow}>Public Audit Ledger</span>
          <h1 className={styles.title}>Verify any ballot chain &amp; tally</h1>
          <p className={styles.lede}>
            Every vote cast on Uniting the People is linked into an append-only SHA-256 hash
            chain. Select an active ballot or paste any ballot UUID below to run live{' '}
            <code>verify_ballot_chain()</code> and <code>verify_tallies()</code> checks directly
            against the ledger.
          </p>
        </header>

        <Suspense fallback={<p className={styles.statusNote}>Loading auditor…</p>}>
          <VerifyClient />
        </Suspense>
      </div>
    </main>
  );
}
