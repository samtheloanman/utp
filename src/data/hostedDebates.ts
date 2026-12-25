export type DebateStanceSide = 'for' | 'against' | 'synthesis';

export interface DebateCitationMeta {
  domain: string;
  sourceName: string;
  bias: string;
  factuality: string;
  isPrimaryRecord: boolean;
}

export interface HostedDebateArgument {
  id: string;
  side: DebateStanceSide;
  roundLabel: string;
  speaker: string;
  role: string;
  claim: string;
  sourceUrl: string;
  citation: DebateCitationMeta;
  createdAt: string;
}

export interface StanceTally {
  for: number;
  against: number;
  unsure: number;
}

export interface HostedDebate {
  id: string;
  title: string;
  resolution: string;
  category: 'AI Legislation' | 'Bitcoin & PQE' | 'Legislative Audit' | 'Cost of Living' | 'Global Governance';
  format: 'Oxford 3-Round' | 'Rapid Policy Clash' | 'Citizen Cross-Exam';
  status: 'open' | 'scheduled' | 'concluded';
  preTally: StanceTally;
  postTally: StanceTally;
  arguments: HostedDebateArgument[];
  createdAt: string;
  isSeeded?: boolean;
}

export const SEEDED_HOSTED_DEBATES: readonly HostedDebate[] = [
  {
    id: 'ai-legislation-architecture',
    title: 'AI Legislation Architecture: Capability/Use-Case Audits vs. Compute Licensing',
    resolution:
      'Resolved: Statutory AI regulation should pair mandatory third-party audits on consequential high-risk deployments with an explicit safe harbor for open-weight research.',
    category: 'AI Legislation',
    format: 'Oxford 3-Round',
    status: 'open',
    preTally: { for: 54, against: 31, unsure: 27 },
    postTally: { for: 72, against: 29, unsure: 11 },
    isSeeded: true,
    createdAt: '2026-12-20T12:00:00.000Z',
    arguments: [
      {
        id: 'arg-ai-1',
        side: 'for',
        roundLabel: 'Opening · For',
        speaker: 'Civic AI Governance Fellow',
        role: 'Public-Interest Standards Lead',
        claim:
          'Consequential-decision liability (credit, healthcare, policing, employment) combined with NIST AI RMF / ISO 42001 conformity protects citizens directly where harm occurs without outlawing university and open-source model weights.',
        sourceUrl: 'https://www.nist.gov/itl/ai-risk-management-framework',
        citation: {
          domain: 'nist.gov',
          sourceName: 'NIST Public Record',
          bias: 'center',
          factuality: 'very-high',
          isPrimaryRecord: true,
        },
        createdAt: '2026-12-20T12:05:00.000Z',
      },
      {
        id: 'arg-ai-2',
        side: 'against',
        roundLabel: 'Opening · Against',
        speaker: 'Frontier Biosecurity Counsel',
        role: 'Catastrophic Risk Analyst',
        claim:
          'Downstream use-case rules cannot contain irreversible CBRN or autonomous cyber-offense proliferation once raw frontier weights above 10^25 FLOPs are irreversibly published online.',
        sourceUrl: 'https://eur-lex.europa.eu/eli/reg/2024/1689/oj',
        citation: {
          domain: 'eur-lex.europa.eu',
          sourceName: 'Official EU Statute Record',
          bias: 'center',
          factuality: 'very-high',
          isPrimaryRecord: true,
        },
        createdAt: '2026-12-20T12:12:00.000Z',
      },
      {
        id: 'arg-ai-3',
        side: 'synthesis',
        roundLabel: 'Synthesis · Bridging Amendment',
        speaker: 'Council of Europe Rule-of-Law Rapporteur',
        role: 'Comparative Law Synthesis',
        claim:
          'Gate irreversible open-weight release only on narrow, accredited CBRN/cyber uplift red-team clearance while keeping general R&D exempt from licensing fees and guaranteeing citizens contestability under CETS No. 225.',
        sourceUrl:
          'https://www.coe.int/en/web/artificial-intelligence/the-framework-convention-on-artificial-intelligence',
        citation: {
          domain: 'coe.int',
          sourceName: 'Council of Europe Treaty Record',
          bias: 'center',
          factuality: 'very-high',
          isPrimaryRecord: true,
        },
        createdAt: '2026-12-20T12:25:00.000Z',
      },
    ],
  },
  {
    id: 'bitcoin-pqe-l2-transition',
    title: 'Bitcoin Quantum & Hash-Power Transition: L2 Hybrid PQE Rollups vs. L1 Soft-Fork First',
    resolution:
      'Resolved: Bitcoin should immediately scale hybrid post-quantum (FIPS 204/205) verification and ZK batch anchoring on Layer 2 while preparing a non-coercive L1 P2QRH commit-reveal vault upgrade.',
    category: 'Bitcoin & PQE',
    format: 'Oxford 3-Round',
    status: 'open',
    preTally: { for: 49, against: 28, unsure: 33 },
    postTally: { for: 68, against: 26, unsure: 16 },
    isSeeded: true,
    createdAt: '2026-12-21T15:00:00.000Z',
    arguments: [
      {
        id: 'arg-btc-1',
        side: 'for',
        roundLabel: 'Opening · For',
        speaker: 'Post-Quantum Protocol Architect',
        role: 'Applied Lattice & Hash Cryptography',
        claim:
          'NIST FIPS 204 (ML-DSA, 2.42 KB) and FIPS 205 (SLH-DSA, 7.85 KB) signatures are 37x–120x larger than Schnorr; verifying them on L2 and settling succinct ZK validity anchors on Bitcoin avoids choking L1 block space while protecting users today.',
        sourceUrl: 'https://csrc.nist.gov/pubs/fips/204/final',
        citation: {
          domain: 'csrc.nist.gov',
          sourceName: 'NIST FIPS Statutory Standard',
          bias: 'center',
          factuality: 'very-high',
          isPrimaryRecord: true,
        },
        createdAt: '2026-12-21T15:08:00.000Z',
      },
      {
        id: 'arg-btc-2',
        side: 'against',
        roundLabel: 'Opening · Against',
        speaker: 'L1 Consensus Conservatism Researcher',
        role: 'Bitcoin Core / UTXO Security',
        claim:
          'Over 4 million BTC sit in Shor-exposed P2PK, reused P2PKH, and Taproot P2TR outputs on Layer 1; L2 scaling alone cannot rescue dormant L1 UTXOs without an L1 hash-based witness output type.',
        sourceUrl: 'https://csrc.nist.gov/pubs/fips/205/final',
        citation: {
          domain: 'csrc.nist.gov',
          sourceName: 'NIST FIPS Statutory Standard',
          bias: 'center',
          factuality: 'very-high',
          isPrimaryRecord: true,
        },
        createdAt: '2026-12-21T15:16:00.000Z',
      },
    ],
  },
  {
    id: 'single-subject-anti-corruption-act',
    title: 'Ending Omnibus Riders & No-Bid Waivers: Mandatory Single-Subject & Public IG Audit Rule',
    resolution:
      'Resolved: Every appropriations or regulatory bill exceeding $10M must obey a single-subject rule, 72-hour public machine-readable diff window, beneficial-ownership disclosure, and automatic Inspector General audit.',
    category: 'Legislative Audit',
    format: 'Citizen Cross-Exam',
    status: 'open',
    preTally: { for: 78, against: 12, unsure: 15 },
    postTally: { for: 88, against: 11, unsure: 6 },
    isSeeded: true,
    createdAt: '2026-12-22T09:30:00.000Z',
    arguments: [
      {
        id: 'arg-aud-1',
        side: 'for',
        roundLabel: 'Opening · For',
        speaker: 'Former Inspector General Counsel',
        role: 'Public Procurement Oversight',
        claim:
          'GAO and OIG post-enactment reviews repeatedly trace multi-billion-dollar relief and procurement fraud to waived upfront verification, sole-source emergency carve-outs, and omnibus riders passed with under 24 hours of review.',
        sourceUrl: 'https://www.gao.gov/fraud-and-improper-payments',
        citation: {
          domain: 'gao.gov',
          sourceName: 'U.S. Government Accountability Office',
          bias: 'center',
          factuality: 'very-high',
          isPrimaryRecord: true,
        },
        createdAt: '2026-12-22T09:35:00.000Z',
      },
      {
        id: 'arg-aud-2',
        side: 'against',
        roundLabel: 'Opening · Against',
        speaker: 'Legislative Procedure Scholar',
        role: 'Congressional Bargaining Analyst',
        claim:
          'Strict single-subject rules in divided legislatures can gridlock must-pass disaster relief or continuing resolutions unless paired with narrow, supermajority-triggered emergency exceptions.',
        sourceUrl: 'https://www.congress.gov/help/learn-about-the-legislative-process',
        citation: {
          domain: 'congress.gov',
          sourceName: 'Official Congressional Record',
          bias: 'center',
          factuality: 'very-high',
          isPrimaryRecord: true,
        },
        createdAt: '2026-12-22T09:45:00.000Z',
      },
    ],
  },
] as const;
