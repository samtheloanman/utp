'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';

export default function AppErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Client route error caught by boundary', {
      digest: error.digest,
      message: error.message,
    });
  }, [error]);

  return (
    <main
      style={{
        maxWidth: 640,
        margin: '4rem auto',
        padding: '2rem 1.5rem',
        background: 'var(--surface)',
        border: '1px solid var(--border)',
        borderRadius: 'var(--r-lg)',
        boxShadow: 'var(--shadow-sm)',
      }}
    >
      <p
        style={{
          fontSize: '0.78rem',
          fontWeight: 700,
          textTransform: 'uppercase',
          letterSpacing: '0.06em',
          color: 'var(--primary-deep)',
          marginBottom: '0.5rem',
        }}
      >
        Client Recovery
      </p>
      <h1
        style={{
          fontSize: '1.6rem',
          fontWeight: 800,
          color: 'var(--ink)',
          marginBottom: '0.65rem',
        }}
      >
        Something interrupted this view
      </h1>
      <p
        style={{
          color: 'var(--ink-soft)',
          lineHeight: 1.6,
          marginBottom: '1.25rem',
        }}
      >
        Your session and recorded votes are safe. Reload this view or continue browsing active legislation.
      </p>
      <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
        <button type="button" className="btn btn-primary" onClick={() => reset()}>
          Try again
        </button>
        <Link href="/bills" className="btn btn-ghost">
          Browse legislation
        </Link>
      </div>
    </main>
  );
}
