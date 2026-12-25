import React, { Suspense } from 'react';
import Link from 'next/link';
import type { Metadata } from 'next';
import { LegislativeAuditClient } from '@/components/civic/LegislativeAuditClient';

export const metadata: Metadata = {
  title: 'Legislative Fraud, Corruption & Integrity Audit | Uniting the People',
  description:
    'Audit past enacted legislation via Inspector General & GAO records, scan new bills for omnibus pork-barrel and no-bid procurement waivers, and promote clean People-First statutes.',
};

export default function AuditPage() {
  return (
    <main style={{ minHeight: '100vh', background: 'var(--bg)', padding: '2.25rem 1.25rem 4rem' }}>
      <div style={{ maxWidth: 980, margin: '0 auto' }}>
        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', marginBottom: '1.25rem' }}>
          <Link
            href="/"
            style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--primary-deep)', textDecoration: 'none' }}
          >
            ← Back to Civic Hub
          </Link>
          <span style={{ color: 'var(--border-2)' }}>·</span>
          <Link
            href="/bills"
            style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--primary-deep)', textDecoration: 'none' }}
          >
            Official Bills Feed
          </Link>
          <span style={{ color: 'var(--border-2)' }}>·</span>
          <Link
            href="/debates"
            style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--primary-deep)', textDecoration: 'none' }}
          >
            Debate Floor
          </Link>
        </div>

        <header style={{ marginBottom: '1.75rem' }}>
          <span
            className="mono"
            style={{
              display: 'inline-block',
              fontSize: '0.74rem',
              fontWeight: 700,
              padding: '0.2rem 0.65rem',
              borderRadius: 'var(--r-pill)',
              background: 'var(--primary-soft)',
              color: 'var(--primary-deep)',
              marginBottom: '0.5rem',
            }}
          >
            Civic Oversight · Evidence-First Legislative Integrity
          </span>
          <h1 style={{ margin: '0 0 0.5rem', fontSize: '2.1rem', color: 'var(--ink)' }}>
            Legislative Fraud, Corruption &amp; Integrity Audit
          </h1>
          <p style={{ margin: 0, maxWidth: '75ch', color: 'var(--ink-soft)', lineHeight: 1.55 }}>
            Inspect post-enactment Inspector General and GAO findings on past laws, scan newly
            introduced bills for sole-source waivers and midnight omnibus riders, and mobilize
            support behind clean, single-subject legislation built for the public.
          </p>
        </header>

        <Suspense fallback={null}>
          <LegislativeAuditClient />
        </Suspense>
      </div>
    </main>
  );
}
