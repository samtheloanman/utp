import React from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getPublishedEditorialArticleBySlug } from '@/lib/news/editorialStore';
import { buildArticleJsonLd, buildSyndicationPackets } from '@/lib/news/syndication';

// Local guards until Track A1 merges shared safeJsonLd/safeHref in src/lib/.
function safeJsonLd(data: unknown): string {
  return JSON.stringify(data)
    .replaceAll('<', '\\u003c')
    .replaceAll('>', '\\u003e')
    .replaceAll('&', '\\u0026')
    .replaceAll('\u2028', '\\u2028')
    .replaceAll('\u2029', '\\u2029');
}

function safeHref(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export const revalidate = 300;

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function PublishedArticlePage({ params }: PageProps) {
  const { slug } = await params;
  const article = await getPublishedEditorialArticleBySlug(slug);
  if (!article) notFound();

  const jsonLd = buildArticleJsonLd(article, 'https://unitingthepeople.org');
  const packets = buildSyndicationPackets(article, 'https://unitingthepeople.org');
  const paragraphs = article.finalBody
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  return (
    <main style={{ maxWidth: 820, margin: '0 auto', padding: '2.25rem 1.25rem 4rem' }}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(jsonLd) }}
      />
      <nav style={{ marginBottom: '1rem', fontSize: '0.86rem' }}>
        <Link href="/news" style={{ color: 'var(--primary-deep)', fontWeight: 600 }}>
          ← Multipolar Wire &amp; Evidence Desk
        </Link>
      </nav>

      <header style={{ marginBottom: '1.5rem', paddingBottom: '1.1rem', borderBottom: '1px solid var(--border)' }}>
        <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--primary-deep)', marginBottom: '0.4rem' }}>
          HUMAN-VERIFIED MULTI-PERSPECTIVE REPORT · {article.license}
        </div>
        <h1 style={{ fontSize: 'clamp(1.7rem, 3vw, 2.3rem)', color: 'var(--ink)', margin: '0 0 0.5rem', lineHeight: 1.22 }}>
          {article.title}
        </h1>
        {article.subtitle && (
          <p style={{ fontSize: '1.05rem', color: 'var(--ink-soft)', margin: '0 0 0.5rem' }}>{article.subtitle}</p>
        )}
        <p style={{ fontSize: '0.83rem', color: 'var(--muted)', margin: 0 }}>
          Approved via Uniting the People Human Editorial Gate
          {article.publishedAt ? ` · Published ${new Date(article.publishedAt).toISOString().slice(0, 10)}` : ''}
        </p>
      </header>

      <section
        aria-label="Executive summary"
        style={{
          padding: '1rem 1.15rem',
          marginBottom: '1.5rem',
          background: 'var(--primary-soft)',
          border: '1px solid var(--primary)',
          borderRadius: 'var(--r-md, 13px)',
          color: 'var(--ink)',
          lineHeight: 1.6,
        }}
      >
        <strong>Verified Summary:</strong> {article.finalSummary}
      </section>

      <article style={{ color: 'var(--ink)', lineHeight: 1.72, fontSize: '1rem' }}>
        {paragraphs.map((p, idx) => (
          <p key={idx} style={{ marginBottom: '1.1rem' }}>
            {p}
          </p>
        ))}
      </article>

      {article.keyTakeaways.length > 0 && (
        <section
          style={{
            marginTop: '1.75rem',
            padding: '1.1rem',
            background: 'var(--surface)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--r-md, 13px)',
          }}
        >
          <h2 style={{ fontSize: '1.1rem', fontWeight: 700, margin: '0 0 0.6rem', color: 'var(--ink)' }}>
            Key Takeaways
          </h2>
          <ul style={{ margin: 0, paddingLeft: '1.2rem', color: 'var(--ink-soft)', lineHeight: 1.6 }}>
            {article.keyTakeaways.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </section>
      )}

      {article.correlatedSolutions.length > 0 && (
        <section
          style={{
            marginTop: '1.25rem',
            padding: '1.1rem',
            background: 'var(--for-soft)',
            border: '1px solid var(--border)',
            borderRadius: 'var(--r-md, 13px)',
          }}
        >
          <h2 style={{ fontSize: '1.1rem', fontWeight: 700, margin: '0 0 0.6rem', color: 'var(--ink)' }}>
            Fact-Correlated Civic Solutions
          </h2>
          {article.correlatedSolutions.map((sol) => (
            <div key={sol.title} style={{ marginBottom: '0.5rem', color: 'var(--ink)' }}>
              <strong>{sol.title}:</strong> {sol.mechanism}
            </div>
          ))}
        </section>
      )}

      {article.citedSources.length > 0 && (
        <section style={{ marginTop: '1.5rem' }}>
          <h2 style={{ fontSize: '1.1rem', fontWeight: 700, margin: '0 0 0.6rem', color: 'var(--ink)' }}>
            Verified Sources Compared ({article.citedSources.length})
          </h2>
          <ul style={{ margin: 0, paddingLeft: '1.2rem', lineHeight: 1.7 }}>
            {article.citedSources.map((src) => {
              const href = safeHref(src.url);
              return (
                <li key={src.url}>
                  {href ? (
                    <a
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ color: 'var(--primary-deep)', fontWeight: 600 }}
                    >
                      {src.name} ↗
                    </a>
                  ) : (
                    <span style={{ color: 'var(--ink-soft)', fontWeight: 600 }}>{src.name}</span>
                  )}
                  {src.lens ? <span style={{ color: 'var(--muted)', fontSize: '0.84rem' }}> ({src.lens})</span> : null}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section
        aria-label="Free republication and syndication notice"
        style={{
          marginTop: '2rem',
          padding: '1.15rem',
          background: 'var(--surface-2)',
          border: '1px solid var(--border-2)',
          borderRadius: 'var(--r-md, 13px)',
          fontSize: '0.85rem',
          color: 'var(--ink-soft)',
        }}
      >
        <strong style={{ color: 'var(--ink)' }}>Republish This Article For Free ({article.license})</strong>
        <p style={{ margin: '0.4rem 0 0.6rem' }}>
          Independent newsrooms, Substack/Ghost writers, and civic publications may republish this report in full with
          canonical attribution to <code>{packets.canonicalUrl}</code> or subscribe via{' '}
          <a href="/news/feed.xml" style={{ color: 'var(--primary-deep)' }}>
            RSS 2.0
          </a>{' '}
          and{' '}
          <a href="/news/feed.json" style={{ color: 'var(--primary-deep)' }}>
            JSON Feed
          </a>
          .
        </p>
      </section>
    </main>
  );
}
