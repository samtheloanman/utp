'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
  boundBillTitle,
  buildCitizenPromotionBrief,
  getEnactedAuditDossiers,
  getPromotedCleanLegislation,
  normalizeOptionalHttpsUrl,
  scanLegislationIntegrity,
  type EnactedAuditDossier,
  type LegislationIntegrityReport,
  type PromotedCleanBill,
  type StoredBillAuditEntry,
} from '@/lib/civic/legislativeAudit';

const OMNIBUS_SAMPLE = {
  billNumber: 'H.R. 9940',
  title: 'Emergency Omnibus Appropriations & Modernization Rider Act',
  jurisdiction: 'US Federal',
  sourceUrl: 'https://www.congress.gov/help/learn-about-the-legislative-process',
  billText:
    'Notwithstanding any other provision of law, competitive bidding requirements are waived for sole-source technology contracts. Filed 12 hours before floor vote as an omnibus division with unrelated riders. Entities formed prior to 2020 with revenue exceeding $5B are exempt from oversight. Inspector General audit reporting shall not apply. No CBO fiscal cost estimate attached.',
};

const CLEAN_SAMPLE = {
  billNumber: 'S.B. 104',
  title: 'Municipal Infrastructure Open Procurement & Public Audit Act',
  jurisdiction: 'State Legislature',
  sourceUrl: 'https://www.gao.gov/fraud-and-improper-payments',
  billText:
    'Single-subject act establishing open competitive bidding for all public works contracts above $50,000. Requires beneficial ownership disclosure and conflict-of-interest certification before award. Mandates annual independent Inspector General audit, includes a Legislative Analyst fiscal note, and sunsets after 5 years.',
};

const PREFILL_KEYS = ['billId', 'billNumber', 'title', 'jurisdiction', 'sourceUrl', 'billText'] as const;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_PROPOSE_TITLE_LEN = 200;

function resolvePrefillParams(
  hookParams: Pick<URLSearchParams, 'get' | 'has' | 'toString'> | null,
): URLSearchParams | null {
  if (hookParams && PREFILL_KEYS.some((k) => hookParams.has(k))) {
    return new URLSearchParams(hookParams.toString());
  }
  if (typeof window !== 'undefined' && window.location.search) {
    const winParams = new URLSearchParams(window.location.search);
    if (PREFILL_KEYS.some((k) => winParams.has(k))) {
      return winParams;
    }
  }
  return null;
}

function buildAuditDraftState(params: URLSearchParams | null) {
  if (!params) {
    const cleanRes = scanLegislationIntegrity(CLEAN_SAMPLE);
    return {
      billId: '',
      draft: { ...CLEAN_SAMPLE },
      report: cleanRes.ok ? cleanRes.report : null,
      scanError: '',
    };
  }
  const rawBillId = params.get('billId')?.trim() ?? '';
  const billId = UUID_RE.test(rawBillId) ? rawBillId : '';
  const rawTitle = params.get('title')?.trim() ?? '';
  const boundedTitle = boundBillTitle(rawTitle, 240);
  const rawBillText = params.get('billText')?.trim() ?? '';
  const expandedText =
    rawTitle.length > 240 && !rawBillText.includes(rawTitle)
      ? [rawTitle, rawBillText].filter(Boolean).join('. ')
      : rawBillText;
  const billText = (
    expandedText.length >= 20
      ? expandedText
      : rawTitle
        ? `${[rawTitle, expandedText].filter(Boolean).join('. ')}. Indexed legislative record; paste full statutory or amendment text from the official source link to inspect detailed clauses.`
        : expandedText
  ).slice(0, 20000);
  const safeSourceUrl = normalizeOptionalHttpsUrl(params.get('sourceUrl')) ?? '';

  const draft = {
    billNumber: params.get('billNumber')?.trim() ?? '',
    title: boundedTitle,
    jurisdiction: params.get('jurisdiction')?.trim() ?? '',
    sourceUrl: safeSourceUrl,
    billText,
  };
  const res = scanLegislationIntegrity({
    billNumber: draft.billNumber || undefined,
    title: draft.title,
    jurisdiction: draft.jurisdiction || undefined,
    sourceUrl: draft.sourceUrl || undefined,
    billText: draft.billText,
  });
  return {
    billId,
    draft,
    report: res.ok ? res.report : null,
    scanError: res.ok ? '' : res.error,
  };
}

export function LegislativeAuditClient() {
  const searchParams = useSearchParams();
  const initialPrefill = resolvePrefillParams(searchParams);
  const prefillKey = initialPrefill?.toString() ?? '';
  const [initialState] = useState(() => buildAuditDraftState(initialPrefill));

  const [tab, setTab] = useState<'new' | 'past' | 'promote'>('new');
  const [linkedBillId, setLinkedBillId] = useState(initialState.billId);

  const [billNumber, setBillNumber] = useState(initialState.draft.billNumber);
  const [title, setTitle] = useState(initialState.draft.title);
  const [jurisdiction, setJurisdiction] = useState(initialState.draft.jurisdiction);
  const [sourceUrl, setSourceUrl] = useState(initialState.draft.sourceUrl);
  const [billText, setBillText] = useState(initialState.draft.billText);

  const [report, setReport] = useState<LegislationIntegrityReport | null>(initialState.report);
  const [scanError, setScanError] = useState<string>(initialState.scanError);

  useEffect(() => {
    if (!prefillKey) return;
    const next = buildAuditDraftState(new URLSearchParams(prefillKey));
    setTab('new');
    setLinkedBillId(next.billId);
    setBillNumber(next.draft.billNumber);
    setTitle(next.draft.title);
    setJurisdiction(next.draft.jurisdiction);
    setSourceUrl(next.draft.sourceUrl);
    setBillText(next.draft.billText);
    setReport(next.report);
    setScanError(next.scanError);
  }, [prefillKey]);

  const [dossiers] = useState<EnactedAuditDossier[]>(() => getEnactedAuditDossiers());
  const [cleanBills] = useState<PromotedCleanBill[]>(() => getPromotedCleanLegislation());
  const [storedAudits, setStoredAudits] = useState<StoredBillAuditEntry[]>([]);
  const [endorseCounts, setEndorseCounts] = useState<Record<string, number>>({});
  const [endorsed, setEndorsed] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (typeof fetch !== 'function') return;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    fetch('/api/audit/legislation', { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { storedBillAudits?: StoredBillAuditEntry[] } | null) => {
        if (!controller.signal.aborted && Array.isArray(data?.storedBillAudits)) {
          setStoredAudits(data.storedBillAudits);
        }
      })
      .catch(() => {
        /* Fallback cleanly when offline */
      })
      .finally(() => clearTimeout(timer));
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, []);

  function applySample(sample: typeof OMNIBUS_SAMPLE) {
    setLinkedBillId('');
    setBillNumber(sample.billNumber);
    setTitle(sample.title);
    setJurisdiction(sample.jurisdiction);
    setSourceUrl(sample.sourceUrl);
    setBillText(sample.billText);
    setScanError('');
    const immediate = scanLegislationIntegrity(sample);
    if (immediate.ok) setReport(immediate.report);
  }

  function handleRunAudit(e: React.FormEvent) {
    e.preventDefault();
    setScanError('');
    const res = scanLegislationIntegrity({
      billNumber,
      title,
      jurisdiction,
      sourceUrl: sourceUrl.trim() || undefined,
      billText,
    });
    if (!res.ok) {
      setScanError(res.error);
      return;
    }
    setReport(res.report);
  }

  function toggleEndorse(bill: PromotedCleanBill) {
    const isNow = !endorsed[bill.id];
    setEndorsed((prev) => ({ ...prev, [bill.id]: isNow }));
    setEndorseCounts((prev) => ({
      ...prev,
      [bill.id]: (prev[bill.id] ?? bill.endorsements) + (isNow ? 1 : -1),
    }));
  }

  async function copyPromotionBrief(bill: PromotedCleanBill) {
    const brief = buildCitizenPromotionBrief(bill);
    try {
      await navigator.clipboard?.writeText(brief);
    } catch {
      /* Clipboard unavailable in non-secure test contexts */
    }
    setCopiedId(bill.id);
  }

  const inputStyle: React.CSSProperties = {
    display: 'block',
    width: '100%',
    marginTop: '0.25rem',
    padding: '0.55rem 0.7rem',
    borderRadius: 'var(--r-sm)',
    border: '1px solid var(--border-2)',
    background: 'var(--surface)',
    fontSize: '0.9rem',
  };

  return (
    <div>
      {/* 3-Mode Tab Navigation (#5 New Bills, #4 Past Enacted Audits, #6 Promote Clean Legislation) */}
      <div
        role="tablist"
        aria-label="Legislative audit modes"
        style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '1.5rem' }}
      >
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'new'}
          className={`catchip${tab === 'new' ? ' active' : ''}`}
          onClick={() => setTab('new')}
        >
          1. Scan New Legislation (#5)
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'past'}
          className={`catchip${tab === 'past' ? ' active' : ''}`}
          onClick={() => setTab('past')}
        >
          2. Past Enacted Audits (#4)
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'promote'}
          className={`catchip${tab === 'promote' ? ' active' : ''}`}
          onClick={() => setTab('promote')}
        >
          3. Promote Clean Legislation (#6)
        </button>
      </div>

      {/* TAB 1: NEW LEGISLATION FRAUD & CORRUPTION RISK SCANNER */}
      {tab === 'new' && (
        <div style={{ display: 'grid', gap: '1.25rem' }}>
          <form
            onSubmit={handleRunAudit}
            className="panel panel-pad"
            aria-label="New legislation integrity scanner"
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '0.75rem',
                flexWrap: 'wrap',
                marginBottom: '0.9rem',
              }}
            >
              <div>
                <h2 style={{ margin: 0, fontSize: '1.25rem', color: 'var(--ink)' }}>
                  Pre-Vote Fraud, Pork-Barrel &amp; Regulatory-Capture Scanner
                </h2>
                <p style={{ margin: '0.25rem 0 0', fontSize: '0.88rem', color: 'var(--muted)' }}>
                  Evaluates pending bills against 6 structural corruption risk indicators and the
                  5-point People’s Charter.
                </p>
              </div>

              <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => applySample(OMNIBUS_SAMPLE)}
                >
                  Load Omnibus No-Bid Sample
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => applySample(CLEAN_SAMPLE)}
                >
                  Load Clean Single-Subject Sample
                </button>
              </div>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                gap: '0.75rem',
                marginBottom: '0.75rem',
              }}
            >
              <label style={{ fontSize: '0.83rem', fontWeight: 600 }}>
                Bill Number
                <input
                  style={inputStyle}
                  value={billNumber}
                  onChange={(e) => setBillNumber(e.target.value)}
                />
              </label>
              <label style={{ fontSize: '0.83rem', fontWeight: 600 }}>
                Jurisdiction
                <input
                  style={inputStyle}
                  value={jurisdiction}
                  onChange={(e) => setJurisdiction(e.target.value)}
                />
              </label>
              <label style={{ fontSize: '0.83rem', fontWeight: 600 }}>
                Official Source URL (https://)
                <input
                  style={inputStyle}
                  type="url"
                  value={sourceUrl}
                  onChange={(e) => setSourceUrl(e.target.value)}
                />
              </label>
            </div>

            <label style={{ fontSize: '0.83rem', fontWeight: 600, display: 'block', marginBottom: '0.75rem' }}>
              Bill Title
              <input
                style={inputStyle}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />
            </label>

            <label style={{ fontSize: '0.83rem', fontWeight: 600, display: 'block', marginBottom: '0.85rem' }}>
              Statutory Text / Summary / Procurement Clauses
              <textarea
                style={inputStyle}
                rows={5}
                value={billText}
                onChange={(e) => setBillText(e.target.value)}
                required
              />
            </label>

            <button type="submit" className="btn btn-primary btn-sm">
              Run Integrity Audit
            </button>

            {scanError && (
              <p role="alert" className="vote-error" style={{ marginTop: '0.7rem' }}>
                {scanError}
              </p>
            )}
          </form>

          {report && (
            <section className="panel panel-pad" aria-label="Integrity scan report">
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '0.75rem',
                  marginBottom: '1rem',
                }}
              >
                <div>
                  <span className="mono" style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>
                    {report.billNumber} · {report.jurisdiction}
                  </span>
                  <h3 style={{ margin: '0.2rem 0 0', fontSize: '1.2rem', color: 'var(--ink)' }}>
                    {report.title}
                  </h3>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                  <span
                    className="mono"
                    style={{
                      fontSize: '1.4rem',
                      fontWeight: 800,
                      color:
                        report.integrityScore >= 80
                          ? 'var(--for)'
                          : report.integrityScore >= 50
                            ? 'var(--accent)'
                            : 'var(--against)',
                    }}
                  >
                    {report.integrityScore}/100
                  </span>
                  <span
                    style={{
                      padding: '0.25rem 0.7rem',
                      borderRadius: 'var(--r-pill)',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      background:
                        report.riskTier === 'Low'
                          ? 'var(--for-soft)'
                          : report.riskTier === 'Moderate'
                            ? 'var(--accent-soft)'
                            : 'var(--against-soft)',
                      color:
                        report.riskTier === 'Low'
                          ? 'var(--for)'
                          : report.riskTier === 'Moderate'
                            ? 'var(--ink)'
                            : 'var(--against)',
                    }}
                  >
                    {report.riskTier}
                  </span>
                </div>
              </div>

              <p
                style={{
                  margin: '0 0 1rem',
                  padding: '0.6rem 0.85rem',
                  borderRadius: 'var(--r-sm)',
                  background: 'var(--surface-2)',
                  border: '1px solid var(--border)',
                  fontSize: '0.82rem',
                  color: 'var(--ink-soft)',
                }}
              >
                <strong>Evidence vs. Interpretation Boundary:</strong> {report.methodologyNote}
              </p>

              {report.flags.length === 0 ? (
                <div
                  style={{
                    padding: '0.9rem',
                    borderRadius: 'var(--r-sm)',
                    background: 'var(--for-soft)',
                    color: 'var(--for)',
                    fontWeight: 600,
                    fontSize: '0.9rem',
                    marginBottom: '1rem',
                  }}
                >
                  0 fraud/corruption risk indicators triggered. People’s Charter checks passed:{' '}
                  {report.peoplesCharter.passedCount}/5.
                </div>
              ) : (
                <div style={{ display: 'grid', gap: '0.7rem', marginBottom: '1rem' }}>
                  {report.flags.map((flag) => (
                    <div
                      key={flag.id}
                      style={{
                        padding: '0.85rem 1rem',
                        borderRadius: 'var(--r-sm)',
                        background: 'var(--against-soft)',
                        border: '1px solid var(--against)',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          gap: '0.5rem',
                          flexWrap: 'wrap',
                        }}
                      >
                        <strong style={{ color: 'var(--ink)', fontSize: '0.92rem' }}>
                          {flag.vector}
                        </strong>
                        <span className="mono" style={{ fontSize: '0.76rem', color: 'var(--against)', fontWeight: 700 }}>
                          -{flag.penaltyPoints} pts · Matched: &ldquo;{flag.matchedIndicator}&rdquo;
                        </span>
                      </div>
                      <p style={{ margin: '0.3rem 0', fontSize: '0.85rem', color: 'var(--ink)' }}>
                        {flag.whyItMatters}
                      </p>
                      <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--primary-deep)', fontWeight: 600 }}>
                        Statutory Fix: {flag.recommendedFix}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {report.positiveSafeguards.length > 0 && (
                <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', marginBottom: '1rem' }}>
                  {report.positiveSafeguards.map((sg) => (
                    <span
                      key={sg}
                      style={{
                        fontSize: '0.76rem',
                        fontWeight: 700,
                        padding: '0.2rem 0.6rem',
                        borderRadius: 'var(--r-pill)',
                        background: 'var(--for-soft)',
                        color: 'var(--for)',
                      }}
                    >
                      ✓ {sg}
                    </span>
                  ))}
                </div>
              )}

              <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
                <Link
                  href={`/propose?title=${encodeURIComponent(
                    (
                      report.flags.length > 0
                        ? `Demand Integrity Audit: ${report.title}`
                        : `Endorse Clean Bill: ${report.title}`
                    ).slice(0, MAX_PROPOSE_TITLE_LEN),
                  )}&description=${encodeURIComponent(
                    report.flags.length > 0
                      ? `Integrity Score ${report.integrityScore}/100 (${report.riskTier}). Triggered vectors: ${report.flags.map((f) => f.vector).join('; ')}.`
                      : `Clean Single-Subject Legislation (${report.integrityScore}/100). Safeguards: ${report.positiveSafeguards.join(', ')}.`,
                  )}${report.sourceUrl ? `&sourceUrl=${encodeURIComponent(report.sourceUrl)}` : ''}${linkedBillId ? `&billId=${encodeURIComponent(linkedBillId)}` : ''}`}
                  className="btn btn-primary btn-sm"
                >
                  {report.flags.length > 0
                    ? 'Flag for Community Audit Ballot'
                    : 'Promote Clean Bill to Community'}
                </Link>
                <Link href="/bills" className="btn btn-ghost btn-sm">
                  Browse Stored Official Bills →
                </Link>
              </div>
            </section>
          )}

          {storedAudits.length > 0 && (
            <section className="panel panel-pad" aria-label="Stored bills integrity overview">
              <h3 style={{ margin: '0 0 0.65rem', fontSize: '1.1rem', color: 'var(--ink)' }}>
                Recently Indexed Legislative Records
              </h3>
              <div style={{ display: 'grid', gap: '0.5rem' }}>
                {storedAudits.map((entry) => (
                  <div
                    key={entry.billId}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '0.75rem',
                      flexWrap: 'wrap',
                      padding: '0.6rem 0.8rem',
                      borderRadius: 'var(--r-sm)',
                      background: 'var(--surface-2)',
                      border: '1px solid var(--border)',
                    }}
                  >
                    <div>
                      <Link
                        href={`/bill/${entry.billId}`}
                        style={{ fontWeight: 600, color: 'var(--ink)', fontSize: '0.9rem' }}
                      >
                        {entry.report.title}
                      </Link>
                      <div style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>
                        {entry.place} · {entry.status}
                      </div>
                    </div>
                    <span className="mono" style={{ fontWeight: 700, color: 'var(--primary-deep)' }}>
                      Score: {entry.report.integrityScore}/100 ({entry.report.riskTier})
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* TAB 2: PAST ENACTED LEGISLATION OIG / GAO POST-ENACTMENT AUDITS (#4) */}
      {tab === 'past' && (
        <div style={{ display: 'grid', gap: '1rem' }}>
          {dossiers.map((d) => (
            <article key={d.id} className="panel panel-pad">
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: '0.5rem',
                  flexWrap: 'wrap',
                  marginBottom: '0.4rem',
                }}
              >
                <span className="mono" style={{ fontSize: '0.76rem', color: 'var(--primary-deep)', fontWeight: 700 }}>
                  {d.citationCode} ({d.enactedYear}) · {d.jurisdiction}
                </span>
                <span
                  style={{
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    padding: '0.15rem 0.6rem',
                    borderRadius: 'var(--r-pill)',
                    background: 'var(--against-soft)',
                    color: 'var(--against)',
                  }}
                >
                  {d.flaggedExposureEstimate}
                </span>
              </div>

              <h2 style={{ margin: '0 0 0.35rem', fontSize: '1.2rem', color: 'var(--ink)' }}>
                {d.statuteTitle}
              </h2>
              <p style={{ margin: '0 0 0.75rem', fontSize: '0.84rem', color: 'var(--muted)' }}>
                Audited by <strong>{d.auditingAuthority}</strong> ({d.auditReportId}) · Scale:{' '}
                {d.appropriatedScale}
              </p>

              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))',
                  gap: '0.9rem',
                  marginBottom: '0.85rem',
                }}
              >
                <div
                  style={{
                    padding: '0.85rem',
                    borderRadius: 'var(--r-sm)',
                    background: 'var(--surface-2)',
                    border: '1px solid var(--border)',
                  }}
                >
                  <strong style={{ fontSize: '0.85rem', color: 'var(--against)' }}>
                    Documented Fraud &amp; Waste Findings
                  </strong>
                  <ul style={{ margin: '0.4rem 0 0', paddingLeft: '1.1rem', fontSize: '0.84rem' }}>
                    {d.fraudOrWasteFindings.map((f) => (
                      <li key={f} style={{ marginBottom: '0.3rem' }}>
                        {f}
                      </li>
                    ))}
                  </ul>
                </div>

                <div
                  style={{
                    padding: '0.85rem',
                    borderRadius: 'var(--r-sm)',
                    background: 'var(--for-soft)',
                    border: '1px solid var(--border)',
                  }}
                >
                  <strong style={{ fontSize: '0.85rem', color: 'var(--for)' }}>
                    Statutory Remedies for Future Bills
                  </strong>
                  <ul style={{ margin: '0.4rem 0 0', paddingLeft: '1.1rem', fontSize: '0.84rem' }}>
                    {d.statutoryRemedies.map((r) => (
                      <li key={r} style={{ marginBottom: '0.3rem' }}>
                        {r}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <a
                href={d.auditSourceUrl}
                target="_blank"
                rel="nofollow noopener noreferrer"
                style={{ fontSize: '0.83rem', fontWeight: 700, color: 'var(--primary-deep)', textDecoration: 'underline' }}
              >
                Official Inspector General / GAO Report ↗
              </a>
            </article>
          ))}
        </div>
      )}

      {/* TAB 3: PROMOTE LEGISLATION BETTER FOR THE PEOPLE (#6) */}
      {tab === 'promote' && (
        <div style={{ display: 'grid', gap: '1rem' }}>
          {cleanBills.map((bill) => {
            const count = endorseCounts[bill.id] ?? bill.endorsements;
            const isEndorsed = Boolean(endorsed[bill.id]);
            return (
              <article key={bill.id} className="panel panel-pad">
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '0.5rem',
                    marginBottom: '0.45rem',
                  }}
                >
                  <span className="mono" style={{ fontSize: '0.76rem', color: 'var(--primary-deep)', fontWeight: 700 }}>
                    {bill.billNumber} · {bill.category} · {bill.jurisdiction}
                  </span>
                  <div style={{ display: 'flex', gap: '0.45rem', alignItems: 'center' }}>
                    <span
                      style={{
                        fontSize: '0.74rem',
                        fontWeight: 700,
                        padding: '0.15rem 0.55rem',
                        borderRadius: 'var(--r-pill)',
                        background: 'var(--for-soft)',
                        color: 'var(--for)',
                      }}
                    >
                      Integrity {bill.integrityScore}/100
                    </span>
                    <span
                      style={{
                        fontSize: '0.74rem',
                        fontWeight: 700,
                        padding: '0.15rem 0.55rem',
                        borderRadius: 'var(--r-pill)',
                        background: 'var(--primary-soft)',
                        color: 'var(--primary-deep)',
                      }}
                    >
                      Bridging Support {bill.bridgingSupportPct}%
                    </span>
                  </div>
                </div>

                <h2 style={{ margin: '0 0 0.4rem', fontSize: '1.2rem', color: 'var(--ink)' }}>
                  {bill.title}
                </h2>
                <p style={{ margin: '0 0 0.7rem', fontSize: '0.9rem', color: 'var(--ink-soft)' }}>
                  {bill.plainSummary}
                </p>

                <ul style={{ margin: '0 0 0.75rem', paddingLeft: '1.15rem', fontSize: '0.86rem', color: 'var(--ink)' }}>
                  {bill.publicBenefits.map((b) => (
                    <li key={b} style={{ marginBottom: '0.25rem' }}>
                      {b}
                    </li>
                  ))}
                </ul>

                <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginBottom: '0.9rem' }}>
                  {bill.safeguardsIncluded.map((s) => (
                    <span
                      key={s}
                      style={{
                        fontSize: '0.74rem',
                        fontWeight: 600,
                        padding: '0.15rem 0.55rem',
                        borderRadius: 'var(--r-pill)',
                        background: 'var(--surface-2)',
                        border: '1px solid var(--border)',
                      }}
                    >
                      ✓ {s}
                    </span>
                  ))}
                </div>

                <div style={{ display: 'flex', gap: '0.55rem', flexWrap: 'wrap', alignItems: 'center' }}>
                  <button
                    type="button"
                    aria-pressed={isEndorsed}
                    className={isEndorsed ? 'btn btn-primary btn-sm' : 'btn btn-ghost btn-sm'}
                    onClick={() => toggleEndorse(bill)}
                  >
                    {isEndorsed ? 'Endorsed' : 'Endorse Clean Bill'} ({count.toLocaleString('en-US')} · Off-chain)
                  </button>

                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => copyPromotionBrief(bill)}
                  >
                    {copiedId === bill.id ? 'Copied Citizen Brief ✓' : 'Copy Cited Citizen Brief'}
                  </button>

                  <Link
                    href={`/propose?title=${encodeURIComponent(bill.title)}&sourceUrl=${encodeURIComponent(bill.sourceUrl)}&description=${encodeURIComponent(bill.plainSummary)}`}
                    className="btn btn-primary btn-sm"
                  >
                    Sponsor on Community Ballot →
                  </Link>

                  <a
                    href={bill.sourceUrl}
                    target="_blank"
                    rel="nofollow noopener noreferrer"
                    style={{
                      marginLeft: 'auto',
                      fontSize: '0.8rem',
                      fontWeight: 700,
                      color: 'var(--primary-deep)',
                      textDecoration: 'underline',
                    }}
                  >
                    Primary Source ↗
                  </a>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
