export interface EnactedAuditDossier {
  id: string;
  statuteTitle: string;
  citationCode: string;
  enactedYear: number;
  jurisdiction: string;
  auditingAuthority: string;
  auditReportId: string;
  auditSourceUrl: string;
  appropriatedScale: string;
  flaggedExposureEstimate: string;
  fraudOrWasteFindings: readonly string[];
  statutoryLoopholes: readonly string[];
  statutoryRemedies: readonly string[];
}

export interface PromotedCleanBill {
  id: string;
  billNumber: string;
  title: string;
  jurisdiction: string;
  category: string;
  integrityScore: number;
  bridgingSupportPct: number;
  endorsements: number;
  sourceUrl: string;
  plainSummary: string;
  publicBenefits: readonly string[];
  safeguardsIncluded: readonly string[];
}

export const ENACTED_AUDIT_DOSSIERS: readonly EnactedAuditDossier[] = [
  {
    id: 'audit-pandemic-relief-self-cert',
    statuteTitle: 'Emergency Relief & Small Business Loan Self-Certification Provisions',
    citationCode: 'Pub. L. 116-136 (CARES Act Emergency Disbursement Clauses)',
    enactedYear: 2020,
    jurisdiction: 'United States (Federal)',
    auditingAuthority: 'U.S. SBA Office of Inspector General & GAO',
    auditReportId: 'SBA-OIG Report 23-09 / GAO-24-107122',
    auditSourceUrl: 'https://www.gao.gov/fraud-and-improper-payments',
    appropriatedScale: '$1.2T+ emergency loan & grant disbursements',
    flaggedExposureEstimate: '$200B+ estimated potential fraud & improper payments (SBA OIG)',
    fraudOrWasteFindings: [
      'Statutory language barred upfront IRS tax-transcript cross-checks and relied on unverified borrower self-certification during initial waves.',
      'Automated shell-entity rings exploited waived Do-Not-Pay Treasury database screening before disbursement.',
    ],
    statutoryLoopholes: [
      'Suspension of standard upfront identity/TIN verification under emergency speed mandates.',
      'Delayed Inspector General real-time API access to disbursement ledgers.',
    ],
    statutoryRemedies: [
      'Require automated real-time Treasury Do-Not-Pay & TIN cryptographic verification prior to disbursement even in emergency statutes.',
      'Embed day-one machine-readable OIG read access and clawback triggers into all appropriations bills.',
    ],
  },
  {
    id: 'audit-omnibus-earmark-procurement',
    statuteTitle: 'Consolidated Omnibus Last-Minute Earmarks & Sole-Source Defense/IT Waivers',
    citationCode: 'Consolidated Appropriations Divisions & FAR Emergency Sole-Source Exceptions',
    enactedYear: 2023,
    jurisdiction: 'United States (Federal)',
    auditingAuthority: 'U.S. Government Accountability Office (GAO)',
    auditReportId: 'GAO High-Risk Series — Federal Contracting & Improper Payments',
    auditSourceUrl: 'https://www.gao.gov/highrisk/overview',
    appropriatedScale: '$1.6T+ multi-division omnibus packages',
    flaggedExposureEstimate: '$236B government-wide reported improper payments across audited FY programs',
    fraudOrWasteFindings: [
      'Multi-thousand-page omnibus bundling prevents line-by-line committee markup and hides non-competitive sole-source procurement waivers.',
      'Bridge contracts and non-competitive extensions bypass competitive rebidding for years past initial emergency justification.',
    ],
    statutoryLoopholes: [
      'Waiver of 72-hour public machine-readable bill-diff review prior to floor votes.',
      'Absence of automatic sunset caps on sole-source "urgent and compelling" contract extensions.',
    ],
    statutoryRemedies: [
      'Enforce hard 72-hour public structured-diff publication before any floor vote.',
      'Cap sole-source waivers at 90 days with mandatory open re-solicitation and beneficial-ownership registry disclosure.',
    ],
  },
  {
    id: 'audit-municipal-subsidy-opaqueness',
    statuteTitle: 'Municipal Tax-Abatement & Special-District Development Incentive Ordinances',
    citationCode: 'State & Municipal Economic Development Tax-Increment / Abatement Authorizations',
    enactedYear: 2022,
    jurisdiction: 'US State & Municipal (GASB Statement 77 Reviewed Jurisdictions)',
    auditingAuthority: 'State Auditors & Governmental Accounting Standards Board (GASB 77) Disclosures',
    auditSourceUrl: 'https://www.gasb.org/',
    auditReportId: 'GASB Statement No. 77 Tax Abatement Disclosure Audits',
    appropriatedScale: '$70B+/yr in state & local corporate tax abatements',
    flaggedExposureEstimate: 'Widespread unverified job-creation pledges lacking clawback enforcement',
    fraudOrWasteFindings: [
      'Special-purpose LLCs received multi-decade property and sales tax abatements without verified net-new job or wage payroll audits.',
      'Campaign-donor or conflict-of-interest beneficial owners remained hidden behind layered shell entities.',
    ],
    statutoryLoopholes: [
      'No mandatory clawback trigger when promised jobs or affordable units fail to materialize.',
      'Exemption of tax expenditures from annual municipal budget re-appropriation votes.',
    ],
    statutoryRemedies: [
      'Mandate public beneficial-ownership disclosure for every subsidy recipient above $50,000.',
      'Require automatic pro-rata tax recapture (clawback) verified against quarterly state payroll filings.',
    ],
  },
] as const;

export const PROMOTED_CLEAN_BILLS: readonly PromotedCleanBill[] = [
  {
    id: 'clean-single-subject-transparency',
    billNumber: 'Model Civic Act · UTP-CA-01',
    title: '72-Hour Public Machine-Readable Diff & Single-Subject Appropriations Standard',
    jurisdiction: 'Federal & State Adoption Template',
    category: 'Anti-Corruption & Governance',
    integrityScore: 96,
    bridgingSupportPct: 89,
    endorsements: 4820,
    sourceUrl: 'https://www.congress.gov/help/learn-about-the-legislative-process',
    plainSummary:
      'Requires every legislative text and amendment to be published in open machine-readable format 72 hours before a vote, bans unrelated omnibus riders, and attaches an independent fiscal note.',
    publicBenefits: [
      'Stops midnight special-interest carve-outs inserted minutes before floor passage.',
      'Lets citizens, journalists, and independent auditors verify every dollar and statutory change before lawmakers vote.',
    ],
    safeguardsIncluded: [
      'Single-subject enforcement',
      '72-hour public diff window',
      'Independent CBO / fiscal note required',
      '5-year sunset & OIG audit mandate',
    ],
  },
  {
    id: 'clean-beneficial-ownership-procurement',
    billNumber: 'Model Civic Act · UTP-CA-02',
    title: 'Open Competitive Procurement & Beneficial-Ownership Registry Act',
    jurisdiction: 'Municipal, State & Federal Procurement',
    category: 'Public Funds & Fraud Prevention',
    integrityScore: 94,
    bridgingSupportPct: 86,
    endorsements: 3915,
    sourceUrl: 'https://www.gao.gov/fraud-and-improper-payments',
    plainSummary:
      'Requires competitive bidding on public contracts over $50,000, caps emergency sole-source waivers at 90 days, and publishes verified human beneficial owners of every vendor.',
    publicBenefits: [
      'Eliminates anonymous shell-company self-dealing and pay-to-play no-bid contracts.',
      'Lowers taxpayer infrastructure and IT costs through transparent competitive bidding.',
    ],
    safeguardsIncluded: [
      'Competitive bidding default',
      'Verified beneficial-owner disclosure',
      '90-day hard cap on emergency waivers',
      'Automatic clawback on fraud or non-delivery',
    ],
  },
  {
    id: 'clean-open-ai-public-safety',
    billNumber: 'Model Civic Act · UTP-CA-03',
    title: 'Citizen AI Contestability, Deepfake Provenance & Open-Research Safe Harbor Act',
    jurisdiction: 'National & State Technology Policy',
    category: 'AI Legislation',
    integrityScore: 92,
    bridgingSupportPct: 81,
    endorsements: 4410,
    sourceUrl: 'https://www.nist.gov/itl/ai-risk-management-framework',
    plainSummary:
      'Guarantees citizens human appeal rights on consequential AI decisions (health, credit, housing, government benefits), requires cryptographic media provenance, and protects open academic/civic AI weights.',
    publicBenefits: [
      'Protects everyday people from unappealable algorithmic denials in healthcare claims, loans, and benefits.',
      'Prevents regulatory capture by keeping open-source research free from incumbent licensing cartels.',
    ],
    safeguardsIncluded: [
      'Human appeal & notice right',
      'Open-weight R&D safe harbor',
      'Accredited CBRN/cyber frontier red-teaming',
      'NIST AI RMF interoperability',
    ],
  },
] as const;
