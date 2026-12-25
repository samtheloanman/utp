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

const PROHIBITION_RE =
  /\b(prohibit(?:s|ed|ing|ion)?|ban(?:s|ned|ning)?|bar(?:s|red|ring)?|forbid(?:s|den|ding)?|repeal(?:s|ed|ing)?|eliminat(?:e|es|ed|ing)|prevent(?:s|ed|ing)?|stop(?:s|ped|ping)?|disallow(?:s|ed|ing)?)\b/i;

const EMERGENCY_CAP_RE = /\bcap(?:s|ped|ping)?\b[^.;]{0,70}\b(?:14|30|45|60|90)[-\s]?days?\b/i;

const EXPLICIT_WAIVER_GRANT_RE =
  /\b(are\s+waived|is\s+waived|shall\s+be\s+waived|shall\s+not\s+apply|exempt\s+from\s+oversight|notwithstanding\s+any\s+other\s+provision)\b/i;

const RISK_RULES: readonly RiskRule[] = [
  {
    id: 'omnibus-rider-rush',
    vector: 'Omnibus Bundling / Rushed Floor Vote (<72h Review)',
    severity: 'high',
    penalty: 18,
    pattern:
      /\b(omnibus|unrelated riders?|(?:[1-9]|[1-6]\d|7[01])\s+hours?\s+before(?:\s+the)?(?:\s+floor)?\s+vote|waiv(?:e|es|ed|ing) the 72-hour|without (?:a )?72-hour|notwithstanding any other provision)\b/i,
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
      /\b(sole-source|single-source|no-bid|competitive bidding (?:requirements? )?(?:are |is |shall be )?waived|exempt from competitive procurement)\b/i,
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
      /\b(inspector general[^.]{0,60}not apply|without (?:independent |inspector general |oig |gao )?audit(?:s| reporting)?|exempt from (?:independent |inspector general )?(?:oversight|audits?)|judicial review[^.]{0,40}(?:barred|not apply|precluded)|audit reporting shall not apply|self-certification without upfront verification)\b/i,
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
      /\b(entities (?:formed|incorporated) (?:prior to|before) \d{4}|revenue exceeding \$\d+[mb]|legacy operator exemption|exclusive grandfather(?:ed)? license)\b/i,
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
      /\b(anonymous\s*llcs?|shell\s+(?:compan(?:y|ies)|entit(?:y|ies))|nominee entit(?:y|ies)|beneficial[\s-]+ownership[^.]{0,40}(?:waived|exempt)|without beneficial[\s-]+ownership disclosure|undisclosed beneficial owners?|confidential recipient)\b/i,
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

function isRemedialOrProhibitoryClause(ruleId: string, clause: string): boolean {
  if (EXPLICIT_WAIVER_GRANT_RE.test(clause)) {
    // Note: "judicial review is barred" is itself an oversight-audit-exemption risk, not a clean-bill prohibition
    return false;
  }
  if (ruleId === 'oversight-audit-exemption' && /\bjudicial review\b/i.test(clause)) {
    return false;
  }
  if (ruleId === 'no-bid-procurement-waiver' && EMERGENCY_CAP_RE.test(clause)) {
    return true;
  }
  return PROHIBITION_RE.test(clause);
}

function findNonNegatedMatch(rule: RiskRule, clauses: readonly string[]): string | null {
  for (const clause of clauses) {
    const match = clause.match(rule.pattern);
    if (match && !isRemedialOrProhibitoryClause(rule.id, clause)) {
      return match[0];
    }
  }
  return null;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_SCAN_TITLE_LEN = 240;
const MAX_SCAN_TEXT_LEN = 20000;
const INDEXED_RECORD_FALLBACK =
  'Indexed legislative record; paste full statutory or amendment text from the official source link to inspect detailed clauses.';

export function normalizeOptionalHttpsUrl(rawUrl: unknown): string | null {
  if (rawUrl === undefined || rawUrl === null || rawUrl === '') {
    return null;
  }
  try {
    const parsed = new URL(String(rawUrl).trim());
    return parsed.protocol === 'https:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export function boundBillTitle(rawTitle: string, maxLen = MAX_SCAN_TITLE_LEN): string {
  const clean = stripTags(rawTitle);
  return clean.length <= maxLen ? clean : clean.slice(0, maxLen).trim();
}

function parseOptionalHttpsUrl(rawUrl: unknown): { ok: true; url: string | null } | { ok: false } {
  if (rawUrl === undefined || rawUrl === null || rawUrl === '') {
    return { ok: true, url: null };
  }
  const normalized = normalizeOptionalHttpsUrl(rawUrl);
  return normalized ? { ok: true, url: normalized } : { ok: false };
}

function evaluateCharterSafeguards(combined: string, flagIds: ReadonlySet<string>) {
  const singleSubjectClarity =
    /\bsingle-subject\b/i.test(combined) && !flagIds.has('omnibus-rider-rush');
  const competitiveProcurement =
    /\b(open competitive bidding|competitive procurement|competitive bidding)\b/i.test(combined) &&
    !flagIds.has('no-bid-procurement-waiver');
  const independentAuditAndSunset =
    /\b(inspector general audit|gao audit|independent audit|oig audit)\b/i.test(combined) &&
    /\bsunset/i.test(combined) &&
    !flagIds.has('oversight-audit-exemption');
  const beneficialOwnershipTransparency =
    /\b(beneficial[\s-]+ownership|beneficial[\s-]+owner|conflict-of-interest)\b/i.test(combined) &&
    !flagIds.has('beneficial-owner-opacity');
  const verifiedFiscalNote =
    /\b(fiscal note|cbo cost estimate|legislative analyst)\b/i.test(combined) &&
    !flagIds.has('fiscal-note-missing');

  const positiveSafeguards: string[] = [];
  if (singleSubjectClarity) positiveSafeguards.push('Single-subject scope verified');
  if (competitiveProcurement) positiveSafeguards.push('Open competitive bidding requirement');
  if (independentAuditAndSunset) {
    positiveSafeguards.push('Independent Inspector General audit + sunset clause');
  }
  if (beneficialOwnershipTransparency) {
    positiveSafeguards.push('Beneficial-ownership & conflict disclosure');
  }
  if (verifiedFiscalNote) positiveSafeguards.push('Independent fiscal note attached');

  return {
    positiveSafeguards,
    scorecard: {
      singleSubjectClarity,
      competitiveProcurement,
      independentAuditAndSunset,
      beneficialOwnershipTransparency,
      verifiedFiscalNote,
      passedCount: positiveSafeguards.length,
    },
  };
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
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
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

  const parsedSource = parseOptionalHttpsUrl(input.sourceUrl);
  if (!parsedSource.ok) {
    return { ok: false, error: 'sourceUrl must be a valid https:// URL' };
  }

  const combined = `${title}. ${billText}`;
  const clauses = combined
    .split(/[.;\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const flags: IntegrityFlag[] = [];
  for (const rule of RISK_RULES) {
    const matched = findNonNegatedMatch(rule, clauses);
    if (matched) {
      flags.push({
        id: rule.id,
        vector: rule.vector,
        severity: rule.severity,
        penaltyPoints: rule.penalty,
        matchedIndicator: matched,
        whyItMatters: rule.whyItMatters,
        recommendedFix: rule.recommendedFix,
      });
    }
  }

  const flagIds = new Set(flags.map((f) => f.id));
  const { positiveSafeguards, scorecard } = evaluateCharterSafeguards(combined, flagIds);
  const totalPenalty = flags.reduce((acc, f) => acc + f.penaltyPoints, 0);
  const integrityScore = Math.max(0, Math.min(100, 80 - totalPenalty + positiveSafeguards.length * 4));

  return {
    ok: true,
    report: {
      billNumber,
      title,
      jurisdiction,
      sourceUrl: parsedSource.url,
      integrityScore,
      riskTier: classifyTier(integrityScore),
      flags,
      positiveSafeguards,
      peoplesCharter: {
        ...scorecard,
        isCleanBillCandidate:
          integrityScore >= 85 && flags.length === 0 && scorecard.passedCount >= 4,
      },
      methodologyNote:
        'Automated structural risk indicator scan (not a legal finding of guilt). Always verify matched clauses against the linked official legislative text.',
    },
  };
}

export interface BillAuditPrefillSource {
  id?: string | null;
  number?: string | null;
  title: string;
  place?: string | null;
  sourceUrl?: string | null;
  status?: string | null;
  summaryOfficial?: string | null;
  lastActionText?: string | null;
}

export interface BillAuditActionSummary {
  actionDate: string;
  actionText: string;
  chamber?: string | null;
}

function assembleStoredBillText(
  bill: BillAuditPrefillSource,
  actions: readonly BillAuditActionSummary[],
  maxLen: number,
): string {
  const fullTitle = stripTags(bill.title);
  const officialSummary = bill.summaryOfficial ? stripTags(bill.summaryOfficial) : '';
  const actionClause =
    actions.length > 0
      ? `Confirmed legislative actions: ${actions
          .slice(0, 5)
          .map((a) => `${a.actionDate} ${a.actionText.trim()}${a.chamber ? ` (${a.chamber})` : ''}`)
          .join('; ')}.`
      : bill.lastActionText?.trim()
        ? `Latest confirmed action: ${bill.lastActionText.trim()}.`
        : '';

  const includeFullTitle = !officialSummary || fullTitle.length > MAX_SCAN_TITLE_LEN;
  const parts = [
    includeFullTitle ? `${fullTitle}.` : '',
    officialSummary,
    bill.status?.trim() ? `Status: ${bill.status.trim()}.` : '',
    actionClause,
  ].filter(Boolean);

  let assembled = parts.join(' ').trim();
  if (!officialSummary || assembled.length < 40) {
    assembled = [assembled, INDEXED_RECORD_FALLBACK].filter(Boolean).join(' ');
  }
  return assembled.slice(0, maxLen);
}

export function prepareStoredBillScanInput(
  bill: BillAuditPrefillSource,
  actions: readonly BillAuditActionSummary[] = [],
): ScanLegislationInput {
  return {
    billNumber: bill.number?.trim() || undefined,
    title: boundBillTitle(bill.title, MAX_SCAN_TITLE_LEN),
    jurisdiction: bill.place?.trim() || 'Stored Jurisdiction',
    sourceUrl: normalizeOptionalHttpsUrl(bill.sourceUrl) ?? undefined,
    billText: assembleStoredBillText(bill, actions, MAX_SCAN_TEXT_LEN),
  };
}

export function buildBillAuditHref(
  bill: BillAuditPrefillSource,
  actions: readonly BillAuditActionSummary[] = [],
): string {
  const params = new URLSearchParams();
  const billId = bill.id?.trim() ?? '';
  const billNumber = bill.number?.trim() ?? '';
  const boundedTitle = boundBillTitle(bill.title, MAX_SCAN_TITLE_LEN);
  const jurisdiction = bill.place?.trim() ?? '';
  const safeSourceUrl = normalizeOptionalHttpsUrl(bill.sourceUrl);

  if (UUID_RE.test(billId)) params.set('billId', billId);
  if (billNumber) params.set('billNumber', billNumber);
  params.set('title', boundedTitle);
  if (jurisdiction) params.set('jurisdiction', jurisdiction);
  if (safeSourceUrl) params.set('sourceUrl', safeSourceUrl);

  params.set('billText', assembleStoredBillText(bill, actions, 1800));
  return `/audit?${params.toString()}`;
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
