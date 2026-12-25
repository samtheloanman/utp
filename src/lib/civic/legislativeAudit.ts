import {
  ENACTED_AUDIT_DOSSIERS,
  PROMOTED_CLEAN_BILLS,
  type EnactedAuditDossier,
  type PromotedCleanBill,
} from '@/data/legislativeAudits';

export type { EnactedAuditDossier, PromotedCleanBill };

export type IntegrityRiskTier = 'Low' | 'Moderate' | 'Elevated' | 'High Scrutiny';

export interface IntegrityFlag {
  id: string;
  vector: string;
  severity: 'high' | 'medium';
  penaltyPoints: number;
  matchedIndicator: string;
  whyItMatters: string;
  recommendedFix: string;
}

export interface PeoplesCharterScorecard {
  singleSubjectClarity: boolean;
  competitiveProcurement: boolean;
  independentAuditAndSunset: boolean;
  beneficialOwnershipTransparency: boolean;
  verifiedFiscalNote: boolean;
  passedCount: number;
  isCleanBillCandidate: boolean;
}

export interface LegislationIntegrityReport {
  billNumber: string;
  title: string;
  jurisdiction: string;
  sourceUrl: string | null;
  integrityScore: number;
  riskTier: IntegrityRiskTier;
  flags: IntegrityFlag[];
  positiveSafeguards: string[];
  peoplesCharter: PeoplesCharterScorecard;
  methodologyNote: string;
}

export interface StoredBillAuditEntry {
  billId: string;
  place: string;
  status: string;
  report: LegislationIntegrityReport;
}

export interface ScanLegislationInput {
  billNumber?: string;
  title: string;
  jurisdiction?: string;
  sourceUrl?: string;
  billText: string;
}

interface RiskRule {
  id: string;
  vector: string;
  severity: 'high' | 'medium';
  penalty: number;
  pattern: RegExp;
  whyItMatters: string;
  recommendedFix: string;
}

const RISK_RULES: readonly RiskRule[] = [
  {
    id: 'omnibus-rider-rush',
    vector: 'Omnibus Bundling / Rushed Floor Vote (<72h Review)',
    severity: 'high',
    penalty: 18,
    pattern:
      /\b(omnibus|unrelated rider|12 hours before|24 hours before|waiv(?:e|ing) the 72-hour|notwithstanding any other provision)\b/i,
    whyItMatters:
      'Bundling unrelated riders or rushing floor votes bypasses committee scrutiny and hides special-interest provisions from voters.',
    recommendedFix:
      'Sever unrelated divisions into single-subject bills and mandate a 72-hour public machine-readable diff window.',
  },
  {
    id: 'no-bid-procurement-waiver',
    vector: 'No-Bid / Sole-Source Procurement Waiver',
    severity: 'high',
    penalty: 20,
    pattern:
      /\b(sole-source|no-bid|competitive bidding (?:requirements? )?(?:are |is |shall be )?waived|exempt from competitive procurement)\b/i,
    whyItMatters:
      'Waiving competitive bidding enables vendor favoritism, inflated pricing, and pay-to-play contracting.',
    recommendedFix:
      'Restore open competitive bidding or cap emergency sole-source authority at 90 days with public justification.',
  },
  {
    id: 'oversight-audit-exemption',
    vector: 'Inspector General / Audit or Judicial Review Exemption',
    severity: 'high',
    penalty: 22,
    pattern:
      /\b(inspector general[^.]{0,60}not apply|exempt from oversight|judicial review[^.]{0,40}(?:barred|not apply|precluded)|audit reporting shall not apply|self-certification without upfront verification)\b/i,
    whyItMatters:
      'Disabling independent OIG/GAO audits or judicial review removes the primary check against post-enactment fraud and waste.',
    recommendedFix:
      'Mandate day-one Inspector General ledger access, annual public audit reporting, and automatic fraud clawbacks.',
  },
  {
    id: 'narrow-incumbent-carveout',
    vector: 'Narrow Special-Interest Carve-Out / Regulatory Capture',
    severity: 'medium',
    penalty: 14,
    pattern:
      /\b(entities formed prior to \d{4}|revenue exceeding \$\d+[mb]|legacy operator exemption|exclusive grandfather(?:ed)? license)\b/i,
    whyItMatters:
      'Bespoke date or revenue thresholds frequently tailor exemptions or subsidies to a single lobbying incumbent.',
    recommendedFix:
      'Replace bespoke entity thresholds with neutral, universally applicable safety and transparency rules.',
  },
  {
    id: 'fiscal-note-missing',
    vector: 'Missing Independent Fiscal / CBO Cost Estimate',
    severity: 'medium',
    penalty: 12,
    pattern:
      /\b(no cbo|missing fiscal note|no fiscal cost estimate|unfunded mandate without appropriation|cost estimate waived)\b/i,
    whyItMatters:
      'Passing appropriations or mandates without an independent fiscal score conceals long-term taxpayer liabilities.',
    recommendedFix:
      'Attach an independent CBO / state Legislative Analyst fiscal note before floor consideration.',
  },
  {
    id: 'beneficial-owner-opacity',
    vector: 'Anonymous Shell / Missing Beneficial-Ownership Disclosure',
    severity: 'medium',
    penalty: 12,
    pattern:
      /\b(anonymousllc|nominee entity|beneficial ownership disclosure waived|confidential recipient)\b/i,
    whyItMatters:
      'Disbursing public funds to opaque entities prevents conflict-of-interest checks.',
    recommendedFix:
      'Require verified human beneficial-ownership and conflict-of-interest disclosure for all recipients >$50,000.',
  },
];

function stripTags(value: string): string {
  return value.replace(/<[^>]*>/g, '').replace(/[<>]/g, '').trim();
}

function classifyTier(score: number): IntegrityRiskTier {
  if (score >= 80) return 'Low';
  if (score >= 60) return 'Moderate';
  if (score >= 40) return 'Elevated';
  return 'High Scrutiny';
}

export function getEnactedAuditDossiers(): EnactedAuditDossier[] {
  return ENACTED_AUDIT_DOSSIERS.map((d) => ({ ...d }));
}

export function getPromotedCleanLegislation(): PromotedCleanBill[] {
  return PROMOTED_CLEAN_BILLS.map((b) => ({ ...b }));
}

export function scanLegislationIntegrity(
  raw: unknown,
): { ok: true; report: LegislationIntegrityReport } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Payload must be a JSON object' };
  }
  const input = raw as Partial<ScanLegislationInput>;
  const title = typeof input.title === 'string' ? stripTags(input.title) : '';
  const billText = typeof input.billText === 'string' ? stripTags(input.billText) : '';
  const billNumber =
    typeof input.billNumber === 'string' && input.billNumber.trim()
      ? stripTags(input.billNumber).slice(0, 60)
      : 'Unnumbered Draft';
  const jurisdiction =
    typeof input.jurisdiction === 'string' && input.jurisdiction.trim()
      ? stripTags(input.jurisdiction).slice(0, 80)
      : 'Unspecified Jurisdiction';

  if (title.length < 3 || title.length > 240) {
    return { ok: false, error: 'Bill title is required (3–240 characters)' };
  }
  if (billText.length < 20 || billText.length > 20000) {
    return { ok: false, error: 'Bill text or summary must be between 20 and 20,000 characters' };
  }

  let sourceUrl: string | null = null;
  if (input.sourceUrl !== undefined && input.sourceUrl !== null && input.sourceUrl !== '') {
    try {
      const parsed = new URL(String(input.sourceUrl).trim());
      if (parsed.protocol !== 'https:') {
        return { ok: false, error: 'sourceUrl must use https://' };
      }
      sourceUrl = parsed.toString();
    } catch {
      return { ok: false, error: 'sourceUrl must be a valid https:// URL' };
    }
  }

  const combined = `${title}. ${billText}`;
  const flags: IntegrityFlag[] = [];
  for (const rule of RISK_RULES) {
    const match = combined.match(rule.pattern);
    if (match) {
      flags.push({
        id: rule.id,
        vector: rule.vector,
        severity: rule.severity,
        penaltyPoints: rule.penalty,
        matchedIndicator: match[0],
        whyItMatters: rule.whyItMatters,
        recommendedFix: rule.recommendedFix,
      });
    }
  }

  const hasSingleSubject = /\bsingle-subject\b/i.test(combined) && !flags.some((f) => f.id === 'omnibus-rider-rush');
  const hasCompetitive = /\b(open competitive bidding|competitive procurement)\b/i.test(combined) && !flags.some((f) => f.id === 'no-bid-procurement-waiver');
  const hasAuditSunset =
    /\b(inspector general audit|gao audit|independent audit)\b/i.test(combined) &&
    /\bsunset/i.test(combined) &&
    !flags.some((f) => f.id === 'oversight-audit-exemption');
  const hasBeneficialOwner = /\b(beneficial ownership|conflict-of-interest)\b/i.test(combined);
  const hasFiscalNote = /\b(fiscal note|cbo cost estimate|legislative analyst)\b/i.test(combined) && !flags.some((f) => f.id === 'fiscal-note-missing');

  const positiveSafeguards: string[] = [];
  if (hasSingleSubject) positiveSafeguards.push('Single-subject scope verified');
  if (hasCompetitive) positiveSafeguards.push('Open competitive bidding requirement');
  if (hasAuditSunset) positiveSafeguards.push('Independent Inspector General audit + sunset clause');
  if (hasBeneficialOwner) positiveSafeguards.push('Beneficial-ownership & conflict disclosure');
  if (hasFiscalNote) positiveSafeguards.push('Independent fiscal note attached');

  const totalPenalty = flags.reduce((acc, f) => acc + f.penaltyPoints, 0);
  const safeguardBonus = positiveSafeguards.length * 4;
  const baseScore = 80 - totalPenalty + safeguardBonus;
  const integrityScore = Math.max(0, Math.min(100, baseScore));

  const charterChecks = [
    hasSingleSubject,
    hasCompetitive,
    hasAuditSunset,
    hasBeneficialOwner,
    hasFiscalNote,
  ];
  const passedCount = charterChecks.filter(Boolean).length;

  return {
    ok: true,
    report: {
      billNumber,
      title,
      jurisdiction,
      sourceUrl,
      integrityScore,
      riskTier: classifyTier(integrityScore),
      flags,
      positiveSafeguards,
      peoplesCharter: {
        singleSubjectClarity: hasSingleSubject,
        competitiveProcurement: hasCompetitive,
        independentAuditAndSunset: hasAuditSunset,
        beneficialOwnershipTransparency: hasBeneficialOwner,
        verifiedFiscalNote: hasFiscalNote,
        passedCount,
        isCleanBillCandidate: integrityScore >= 85 && flags.length === 0 && passedCount >= 4,
      },
      methodologyNote:
        'Automated structural risk indicator scan (not a legal finding of guilt). Always verify matched clauses against the linked official legislative text.',
    },
  };
}

export function buildCitizenPromotionBrief(bill: PromotedCleanBill): string {
  const benefits = bill.publicBenefits.map((b) => `- ${b}`).join('\n');
  const safeguards = bill.safeguardsIncluded.join(' · ');
  return [
    `[Citizen Legislation Brief] ${bill.billNumber}: ${bill.title} (${bill.jurisdiction})`,
    `Integrity Score: ${bill.integrityScore}/100 · Cross-Partisan Bridging Consensus: ${bill.bridgingSupportPct}%`,
    `Summary: ${bill.plainSummary}`,
    `Why it serves the public:\n${benefits}`,
    `Anti-Corruption Safeguards: ${safeguards}`,
    `Primary Source: ${bill.sourceUrl}`,
  ].join('\n');
}
