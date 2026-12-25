import Link from 'next/link';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import {
  getBillActions,
  getNextScheduledAction,
  getStoredBill,
  getTally,
  tallyPercent,
} from '@/lib/civic/storedBills';
import { buildBillAuditHref } from '@/lib/civic/legislativeAudit';
import { VotePanel } from '@/components/issue/VotePanel';

export const dynamic = 'force-dynamic';

interface PageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const bill = await getStoredBill(id);
  if (!bill) {
    return { title: 'Bill Not Found | Uniting the People' };
  }
  const metaParts = [bill.place, bill.number, bill.status].filter(Boolean).join(' · ');
  const description = metaParts
    ? `${metaParts}. Read official legislative actions and cast your civic vote on Uniting the People.`
    : 'Read official legislative actions and cast your civic vote on Uniting the People.';
  return {
    title: `${bill.number ? `${bill.number}: ` : ''}${bill.title} | Uniting the People`,
    description,
    openGraph: {
      title: `${bill.number ? `${bill.number}: ` : ''}${bill.title}`,
      description,
      type: 'article',
    },
    twitter: {
      card: 'summary',
      title: `${bill.number ? `${bill.number}: ` : ''}${bill.title}`,
      description,
    },
  };
}

export default async function BillPage({ params }: PageProps) {
  const { id } = await params;
  const bill = await getStoredBill(id);
  if (!bill) notFound();
  const [tally, actions] = await Promise.all([getTally(bill.id), getBillActions(bill.id)]);
  const nextEvent = getNextScheduledAction(actions);
  const proposeHref = `/propose?title=${encodeURIComponent(bill.title.trim().slice(0, 200))}&sourceUrl=${encodeURIComponent(bill.sourceUrl)}&billId=${bill.id}`;
  const auditHref = buildBillAuditHref(bill, actions);

  return (
    <article style={{ padding: '2rem 1.25rem', maxWidth: 900, margin: '0 auto' }}>
      <p style={{ marginBottom: '0.75rem' }}>
        <Link href="/bills" style={{ color: 'var(--primary-deep, #0E7C96)', textDecoration: 'underline' }}>
          All bills
        </Link>
        {bill.level ? (
          <span
            style={{
              marginLeft: '0.75rem',
              fontSize: '0.75rem',
              fontWeight: 600,
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
              padding: '0.15rem 0.5rem',
              borderRadius: '999px',
              background: 'var(--primary-soft, #E2F3F7)',
              color: 'var(--primary-deep, #0E7C96)',
            }}
          >
            {bill.level === 'municipal' ? 'City' : bill.level}
          </span>
        ) : null}
      </p>

      <h1 style={{ fontSize: '1.75rem', fontWeight: 'bold', margin: '0.5rem 0', color: 'var(--ink, #082A33)' }}>
        {bill.title}
      </h1>
      <p style={{ color: 'var(--muted, #5E7A82)' }}>
        {[bill.place, bill.number, bill.status].filter(Boolean).join(' · ')}
      </p>
      <p style={{ marginTop: '0.5rem', fontSize: '0.92rem' }}>
        <a
          href={bill.sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          style={{ color: 'var(--primary-deep, #0E7C96)', textDecoration: 'underline' }}
        >
          Read it at the source
        </a>
        {bill.updatedAt ? <span> · last fetched {bill.updatedAt.slice(0, 10)}</span> : null}
      </p>

      {nextEvent ? (
        <div
          role="status"
          style={{
            marginTop: '1rem',
            padding: '0.75rem 1rem',
            borderRadius: 'var(--r-sm, 9px)',
            background: 'var(--primary-soft, #E2F3F7)',
            border: '1px solid var(--primary, #17A6C8)',
            color: 'var(--ink, #082A33)',
            fontSize: '0.9rem',
          }}
        >
          <strong>Next confirmed event ({nextEvent.actionDate}):</strong> {nextEvent.actionText}
        </div>
      ) : null}

      <section aria-label="Civic vote" style={{ marginTop: '1.25rem' }}>
        <p style={{ fontWeight: 600 }}>
          {tally.total} {tally.total === 1 ? 'vote' : 'votes'} so far
        </p>
        <div style={{ maxWidth: 420, marginTop: '0.75rem' }}>
          <VotePanel issue={{ id: bill.id, ...tallyPercent(tally) }} returnPath={`/bill/${bill.id}`} />
        </div>
      </section>

      {actions.length > 0 ? (
        <section
          aria-label="Confirmed legislative history"
          style={{
            marginTop: '1.75rem',
            padding: '1rem 1.25rem',
            background: 'var(--surface, #FFFFFF)',
            border: '1px solid var(--border, #E1EAEC)',
            borderRadius: 'var(--r-md, 13px)',
          }}
        >
          <h2 style={{ fontSize: '1.1rem', fontWeight: 700, marginBottom: '0.75rem', color: 'var(--ink, #082A33)' }}>
            Confirmed legislative actions
          </h2>
          <ol style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {actions.map((a) => (
              <li
                key={a.id}
                style={{
                  display: 'flex',
                  gap: '0.75rem',
                  padding: '0.45rem 0',
                  borderBottom: '1px solid var(--hairline, #EEF4F5)',
                  fontSize: '0.9rem',
                }}
              >
                <time dateTime={a.actionDate} className="mono" style={{ color: 'var(--muted, #5E7A82)', whiteSpace: 'nowrap' }}>
                  {a.actionDate}
                </time>
                <span style={{ color: 'var(--ink-soft, #2A4750)' }}>
                  {a.actionText}
                  {a.chamber ? ` (${a.chamber})` : ''}
                </span>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      <p style={{ marginTop: '1.5rem', display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
        <Link href={proposeHref} style={{ color: 'var(--primary-deep, #0E7C96)', textDecoration: 'underline' }}>
          Propose action on this bill
        </Link>
        <Link href={auditHref} style={{ color: 'var(--primary-deep, #0E7C96)', textDecoration: 'underline' }}>
          Audit bill text for fraud &amp; rider risks
        </Link>
      </p>
    </article>
  );
}
