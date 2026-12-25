import { describe, expect, it } from 'vitest';
import {
  buildBillAuditHref,
  buildCitizenPromotionBrief,
  getEnactedAuditDossiers,
  getPromotedCleanLegislation,
  scanLegislationIntegrity,
} from './legislativeAudit';

describe('Legislative Fraud/Corruption Audit & People-First Promoter', () => {
  it('provides official OIG/GAO-sourced post-enactment audit dossiers for past legislation', () => {
    const dossiers = getEnactedAuditDossiers();
    expect(dossiers.length).toBeGreaterThanOrEqual(3);
    for (const dossier of dossiers) {
      expect(dossier.auditSourceUrl.startsWith('https://')).toBe(true);
      expect(dossier.fraudOrWasteFindings.length).toBeGreaterThanOrEqual(2);
      expect(dossier.statutoryRemedies.length).toBeGreaterThanOrEqual(2);
    }
  });

  it('flags corruption and fraud risk vectors on opaque omnibus bills with no-bid waivers', () => {
    const result = scanLegislationIntegrity({
      billNumber: 'H.R. 9999',
      title: 'Emergency Omnibus Appropriations and Special Industry Modernization Act',
      jurisdiction: 'US Federal',
      sourceUrl: 'https://www.congress.gov/bill/119th-congress/house-bill/9999',
      billText:
        'Notwithstanding any other provision of law, competitive bidding requirements under the Federal Acquisition Regulation are waived for sole-source contracts. Filed 12 hours before floor vote as a 1,400-page omnibus division with unrelated riders. Entities formed prior to 2021 with annual revenue exceeding $5B are exempt from oversight. Judicial review and Inspector General audit reporting shall not apply. No CBO fiscal cost estimate attached.',
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.report.integrityScore).toBeLessThanOrEqual(35);
      expect(result.report.riskTier).toBe('High Scrutiny');
      expect(result.report.flags.length).toBeGreaterThanOrEqual(4);
      expect(result.report.peoplesCharter.passedCount).toBeLessThan(3);
    }
  });

  it('rewards clean, single-subject, transparent bills with audit, sunset, and fiscal notes', () => {
    const result = scanLegislationIntegrity({
      billNumber: 'S.B. 104',
      title: 'Municipal Infrastructure Competitive Procurement & Public Dashboard Act',
      jurisdiction: 'State Legislature',
      sourceUrl: 'https://leginfo.legislature.ca.gov/',
      billText:
        'Single-subject act establishing open competitive bidding for all public works contracts above $50,000. Requires beneficial ownership disclosure and conflict-of-interest certification prior to award. Mandates annual independent Inspector General audit published as open machine-readable data, includes an independent fiscal note from the Legislative Analyst Office, and sunsets after 5 years unless reauthorized.',
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.report.integrityScore).toBeGreaterThanOrEqual(85);
      expect(result.report.riskTier).toBe('Low');
      expect(result.report.flags.length).toBe(0);
      expect(result.report.peoplesCharter.isCleanBillCandidate).toBe(true);
    }
  });

  it('rejects empty bill text or non-https source URLs at the validation boundary', () => {
    expect(
      scanLegislationIntegrity({
        title: 'Empty Bill',
        jurisdiction: 'Federal',
        billText: '   ',
      }).ok,
    ).toBe(false);

    expect(
      scanLegislationIntegrity({
        title: 'Bad Source URL Bill',
        jurisdiction: 'Federal',
        sourceUrl: 'ftp://bad.example.com/bill',
        billText: 'A valid length legislative summary text for testing URL validation.',
      }).ok,
    ).toBe(false);
  });

  it('lists People-First clean legislation and generates copyable cited citizen promotion briefs', () => {
    const cleanBills = getPromotedCleanLegislation();
    expect(cleanBills.length).toBeGreaterThanOrEqual(3);
    const brief = buildCitizenPromotionBrief(cleanBills[0]);
    expect(brief).toContain(cleanBills[0].title);
    expect(brief).toContain(cleanBills[0].sourceUrl);
    expect(brief).toContain('Why it serves the public:');
  });

  it('does not trigger false-positive flags on anti-corruption bills that ban omnibus riders or prohibit/cap sole-source waivers', () => {
    for (const clean of getPromotedCleanLegislation()) {
      const res = scanLegislationIntegrity({
        billNumber: clean.billNumber,
        title: clean.title,
        jurisdiction: clean.jurisdiction,
        sourceUrl: clean.sourceUrl,
        billText: `${clean.plainSummary} ${clean.publicBenefits.join(' ')}`,
      });
      expect(res.ok).toBe(true);
      if (res.ok) {
        expect(res.report.flags).toEqual([]);
      }
    }

    const antiCorruption = scanLegislationIntegrity({
      billNumber: 'H.R. 410',
      title: 'Clean Contracting & Omnibus Prohibition Act',
      jurisdiction: 'US Federal',
      sourceUrl: 'https://www.congress.gov/',
      billText:
        'Single-subject act mandating open competitive bidding on all contracts over $50,000. Sole-source and no-bid contracts are strictly prohibited, and emergency sole-source waivers are capped at 90 days. Unrelated omnibus riders are banned. Requires beneficial ownership disclosure, CBO cost estimate, independent audit, and 5-year sunset.',
    });
    expect(antiCorruption.ok).toBe(true);
    if (antiCorruption.ok) {
      expect(antiCorruption.report.flags).toEqual([]);
      expect(antiCorruption.report.peoplesCharter.isCleanBillCandidate).toBe(true);
      expect(antiCorruption.report.integrityScore).toBe(100);
    }
  });

  it('detects anonymous LLC / shell-company opacity, <72h rushed floor votes, and rejects array payloads', () => {
    expect(scanLegislationIntegrity([]).ok).toBe(false);

    const shellAndRush = scanLegislationIntegrity({
      billNumber: 'S.B. 882',
      title: 'Accelerated Development Grant Act',
      jurisdiction: 'State Legislature',
      billText:
        'Disburses $75,000,000 in direct development grants to an anonymous LLC or shell company without beneficial ownership disclosure, scheduled 6 hours before floor vote.',
    });
    expect(shellAndRush.ok).toBe(true);
    if (shellAndRush.ok) {
      const ids = shellAndRush.report.flags.map((f) => f.id);
      expect(ids).toContain('beneficial-owner-opacity');
      expect(ids).toContain('omnibus-rider-rush');
    }
  });

  it('builds a prefilled /audit href from a stored bill and its legislative actions', () => {
    const href = buildBillAuditHref(
      {
        number: 'Ord. 240812',
        title: 'Emergency Sole-Source Transit Procurement Ordinance',
        place: 'San Francisco',
        sourceUrl: 'https://sfgov.legistar.com/LegislationDetail.aspx?ID=123',
        status: 'In Committee',
        summaryOfficial: 'Waives competitive bidding for sole-source transit contracts.',
      },
      [
        {
          actionDate: '2026-12-18',
          actionText: 'Referred to Budget and Finance Committee',
          chamber: 'Board of Supervisors',
        },
      ],
    );

    expect(href.startsWith('/audit?')).toBe(true);
    const sp = new URLSearchParams(href.slice('/audit?'.length));
    expect(sp.get('billNumber')).toBe('Ord. 240812');
    expect(sp.get('title')).toBe('Emergency Sole-Source Transit Procurement Ordinance');
    expect(sp.get('jurisdiction')).toBe('San Francisco');
    expect(sp.get('sourceUrl')).toBe('https://sfgov.legistar.com/LegislationDetail.aspx?ID=123');
    expect(sp.get('billText')).toContain('Waives competitive bidding for sole-source transit contracts.');
    expect(sp.get('billText')).toContain('Referred to Budget and Finance Committee');

    const unnumbered = buildBillAuditHref({
      number: '',
      title: 'Neighborhood Parks Open Audit Measure',
      place: null,
      sourceUrl: 'http://insecure.example.gov/bill',
      status: null,
    });
    const sp2 = new URLSearchParams(unnumbered.slice('/audit?'.length));
    expect(sp2.has('billNumber')).toBe(false);
    expect(sp2.has('sourceUrl')).toBe(false);
    expect(sp2.get('title')).toBe('Neighborhood Parks Open Audit Measure');
    expect((sp2.get('billText') ?? '').length).toBeGreaterThanOrEqual(20);
  });

  it('handles >240-char stored bill titles, short (<20-char) official summaries, malformed/uppercase URLs, and billId forwarding', () => {
    const longPrefix =
      'Ordinance amending the Municipal Administrative Code across multiple departments to authorize emergency municipal transit and technology modernization contracts and ';
    const longTitle = `${longPrefix}waiving competitive bidding requirements for sole-source awards above $10,000,000 without Inspector General audit reporting across all city agencies`;
    expect(longTitle.length).toBeGreaterThan(240);

    const longHref = buildBillAuditHref({
      id: '3f2b6c1e-8a4d-4c2b-9e1f-0a1b2c3d4e5f',
      number: 'Ord. 240999',
      title: longTitle,
      place: 'San Francisco',
      sourceUrl: 'HTTPS://sfgov.legistar.com/LegislationDetail.aspx?ID=999',
      status: null,
      summaryOfficial: 'See attached.',
    });

    const spLong = new URLSearchParams(longHref.slice('/audit?'.length));
    expect(spLong.get('billId')).toBe('3f2b6c1e-8a4d-4c2b-9e1f-0a1b2c3d4e5f');
    expect((spLong.get('title') ?? '').length).toBeLessThanOrEqual(240);
    expect(spLong.get('sourceUrl')).toBe('https://sfgov.legistar.com/LegislationDetail.aspx?ID=999');

    const scannedLong = scanLegislationIntegrity({
      billNumber: spLong.get('billNumber') ?? undefined,
      title: spLong.get('title') ?? '',
      jurisdiction: spLong.get('jurisdiction') ?? undefined,
      sourceUrl: spLong.get('sourceUrl') ?? undefined,
      billText: spLong.get('billText') ?? '',
    });
    expect(scannedLong.ok).toBe(true);
    if (scannedLong.ok) {
      const flagIds = scannedLong.report.flags.map((f) => f.id);
      expect(flagIds).toContain('no-bid-procurement-waiver');
      expect(flagIds).toContain('oversight-audit-exemption');
    }

    // Malformed https:// URL and short summaryOfficial with no actions/status must still produce a scannable href
    const malformedUrlHref = buildBillAuditHref({
      title: 'Transit Fare Transparency Ordinance',
      sourceUrl: 'https://bad url with spaces',
      summaryOfficial: 'Short note.',
      status: null,
    });
    const spMalformed = new URLSearchParams(malformedUrlHref.slice('/audit?'.length));
    expect(spMalformed.has('sourceUrl')).toBe(false);
    const scannedShort = scanLegislationIntegrity({
      title: spMalformed.get('title') ?? '',
      sourceUrl: spMalformed.get('sourceUrl') ?? undefined,
      billText: spMalformed.get('billText') ?? '',
    });
    expect(scannedShort.ok).toBe(true);
  });
});
