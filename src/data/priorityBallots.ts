export interface SeededPriorityBallotOption {
  id: string;
  option_key: string;
  option_text: string;
  sort_order: number;
  vote_count: number;
  cohort_counts: {
    global: number;
    in_country: number;
    displaced_diaspora: number;
  };
}

export interface SeededPriorityBallot {
  id: string;
  title: string;
  description: string;
  category: 'Technology' | 'Governance' | 'Economy';
  status: 'active';
  options: readonly SeededPriorityBallotOption[];
  cohort_totals: {
    global: number;
    in_country: number;
    displaced_diaspora: number;
  };
  created_at: string;
  closes_at: string | null;
}

const ZERO_COHORTS = {
  global: 0,
  in_country: 0,
  displaced_diaspora: 0,
} as const;

export const SEEDED_PRIORITY_BALLOTS: readonly SeededPriorityBallot[] = [
  {
    id: 'a1000000-0000-4000-8000-000000000001',
    title:
      'How should statutory AI legislation balance consequential-risk accountability, cross-jurisdiction alignment, and open-weight innovation?',
    description:
      'Compares downstream high-risk deployment audits, cryptographic provenance, and open-weight research safe harbors (NIST AI RMF / CETS 225 synthesis) against pre-training compute licensing (EU AI Act Art. 51+), state sectoral liability (CO SB 24-205), or existing tort courts.',
    category: 'Technology',
    status: 'active',
    created_at: '2026-12-25T12:00:00.000Z',
    closes_at: null,
    cohort_totals: { ...ZERO_COHORTS },
    options: [
      {
        id: 'a1000000-0000-4000-8000-000000000101',
        option_key: 'usecase_audits',
        option_text:
          'Mandatory third-party audits on consequential high-risk deployments, C2PA provenance, and explicit open-weight R&D safe harbor',
        sort_order: 0,
        vote_count: 0,
        cohort_counts: { ...ZERO_COHORTS },
      },
      {
        id: 'a1000000-0000-4000-8000-000000000102',
        option_key: 'compute_licensing',
        option_text:
          'Ex-ante government compute licensing and pre-release safety sign-off above frontier FLOP thresholds',
        sort_order: 1,
        vote_count: 0,
        cohort_counts: { ...ZERO_COHORTS },
      },
      {
        id: 'a1000000-0000-4000-8000-000000000103',
        option_key: 'rights_treaty',
        option_text:
          'Binding international human-rights treaty (Council of Europe CETS 225 model) with domestic sectoral enforcement',
        sort_order: 2,
        vote_count: 0,
        cohort_counts: { ...ZERO_COHORTS },
      },
      {
        id: 'a1000000-0000-4000-8000-000000000104',
        option_key: 'existing_tort_law',
        option_text:
          'No new AI-specific statutes; enforce existing fraud, civil-rights, product-liability, and antitrust law',
        sort_order: 3,
        vote_count: 0,
        cohort_counts: { ...ZERO_COHORTS },
      },
    ],
  },
  {
    id: 'b2000000-0000-4000-8000-000000000002',
    title:
      'How should Bitcoin execute its Layer-2 Post-Quantum Encryption (PQE) transition and verify transactions under hash-power constraints?',
    description:
      'NIST FIPS 204 (ML-DSA, 2.42 KB) and FIPS 205 (SLH-DSA, 7.85 KB) signatures are 37x–120x larger than Schnorr while post-halving block subsidies decline. Evaluates hybrid L2 PQ verification + ZK batch anchoring vs. L1 hash-based soft-fork vaults and decentralized Stratum V2 templates.',
    category: 'Technology',
    status: 'active',
    created_at: '2026-12-25T11:55:00.000Z',
    closes_at: null,
    cohort_totals: { ...ZERO_COHORTS },
    options: [
      {
        id: 'b2000000-0000-4000-8000-000000000201',
        option_key: 'hybrid_zk_anchor',
        option_text:
          'Scale Hybrid secp256k1 + FIPS 204 (ML-DSA) on Bitcoin L2 with succinct ZK batch anchors now while preparing opt-in L1 P2QRH vaults',
        sort_order: 0,
        vote_count: 0,
        cohort_counts: { ...ZERO_COHORTS },
      },
      {
        id: 'b2000000-0000-4000-8000-000000000202',
        option_key: 'stark_stratum',
        option_text:
          'Deploy transparent hash-based ZK-STARK validity rollups paired with Stratum V2 miner-built templates for low-subsidy resilience',
        sort_order: 1,
        vote_count: 0,
        cohort_counts: { ...ZERO_COHORTS },
      },
      {
        id: 'b2000000-0000-4000-8000-000000000203',
        option_key: 'hash_vault_fork',
        option_text:
          'Prioritize a conservative Bitcoin L1 SLH-DSA (FIPS 205) commit-reveal soft-fork before expanding Layer-2 settlement',
        sort_order: 2,
        vote_count: 0,
        cohort_counts: { ...ZERO_COHORTS },
      },
      {
        id: 'b2000000-0000-4000-8000-000000000204',
        option_key: 'ossify_consensus',
        option_text:
          'Keep L1 and merge-mined L2 consensus unchanged until fault-tolerant quantum computers exceed 2,000 logical qubits',
        sort_order: 3,
        vote_count: 0,
        cohort_counts: { ...ZERO_COHORTS },
      },
    ],
  },
  {
    id: 'c3000000-0000-4000-8000-000000000003',
    title:
      'Require single-subject bills, 72-hour public diffs, and automatic Inspector General audits to stop legislative fraud and omnibus riders?',
    description:
      'Inspector General and GAO post-enactment audits trace billions in procurement and relief fraud to waived competitive bidding, midnight omnibus riders, and opaque shell-company contractors. Tests binding ex-ante legislative integrity rules before public funds are disbursed.',
    category: 'Governance',
    status: 'active',
    created_at: '2026-12-25T11:50:00.000Z',
    closes_at: null,
    cohort_totals: { ...ZERO_COHORTS },
    options: [
      {
        id: 'c3000000-0000-4000-8000-000000000301',
        option_key: 'single_subject_ig',
        option_text:
          'Mandate single-subject bills, 72-hour machine-readable diffs, beneficial-owner disclosure, and automatic IG audits above $10M',
        sort_order: 0,
        vote_count: 0,
        cohort_counts: { ...ZERO_COHORTS },
      },
      {
        id: 'c3000000-0000-4000-8000-000000000302',
        option_key: 'cap_nobid_waivers',
        option_text:
          'Cap emergency sole-source waivers at 30 days with statutory clawbacks and real-time public contract ledgers',
        sort_order: 1,
        vote_count: 0,
        cohort_counts: { ...ZERO_COHORTS },
      },
      {
        id: 'c3000000-0000-4000-8000-000000000303',
        option_key: 'supermajority_rule',
        option_text:
          'Allow omnibus packages only under a 2/3 supermajority emergency vote with mandatory CBO/fiscal scoring and 5-year sunset',
        sort_order: 2,
        vote_count: 0,
        cohort_counts: { ...ZERO_COHORTS },
      },
      {
        id: 'c3000000-0000-4000-8000-000000000304',
        option_key: 'post_audit_only',
        option_text:
          'Preserve legislative omnibus bargaining flexibility and rely on post-enactment Inspector General and DOJ prosecutions',
        sort_order: 3,
        vote_count: 0,
        cohort_counts: { ...ZERO_COHORTS },
      },
    ],
  },
  {
    id: 'd4000000-0000-4000-8000-000000000004',
    title:
      'Which People-First legislative package would most effectively lower housing, energy, and essential living costs?',
    description:
      'Evaluates structural permitting and anti-monopoly transparency reforms against national price stabilization caps, public-private workforce builders, and broad supply-chain tax relief.',
    category: 'Economy',
    status: 'active',
    created_at: '2026-12-25T11:45:00.000Z',
    closes_at: null,
    cohort_totals: { ...ZERO_COHORTS },
    options: [
      {
        id: 'd4000000-0000-4000-8000-000000000401',
        option_key: 'supply_permitting',
        option_text:
          'By-right housing & clean-energy permitting reform paired with anti-monopoly grocery and healthcare price transparency',
        sort_order: 0,
        vote_count: 0,
        cohort_counts: { ...ZERO_COHORTS },
      },
      {
        id: 'd4000000-0000-4000-8000-000000000402',
        option_key: 'rent_vouchers',
        option_text:
          'National rent stabilization caps (CPI + 3%) paired with targeted low-income utility and housing vouchers',
        sort_order: 1,
        vote_count: 0,
        cohort_counts: { ...ZERO_COHORTS },
      },
      {
        id: 'd4000000-0000-4000-8000-000000000403',
        option_key: 'public_builders',
        option_text:
          'Public-private revolving loan funds for non-profit workforce housing and municipal grid upgrades',
        sort_order: 2,
        vote_count: 0,
        cohort_counts: { ...ZERO_COHORTS },
      },
      {
        id: 'd4000000-0000-4000-8000-000000000404',
        option_key: 'tax_tariff_relief',
        option_text:
          'Eliminate zoning/tariff barriers and payroll taxes on essential supply chains without price controls',
        sort_order: 3,
        vote_count: 0,
        cohort_counts: { ...ZERO_COHORTS },
      },
    ],
  },
] as const;

export function findSeededPriorityBallot(id: string): SeededPriorityBallot | null {
  const target = id.trim().toLowerCase();
  return SEEDED_PRIORITY_BALLOTS.find((b) => b.id.toLowerCase() === target) ?? null;
}
