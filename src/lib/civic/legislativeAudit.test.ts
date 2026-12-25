import { describe, expect, it } from 'vitest';
import {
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
});
