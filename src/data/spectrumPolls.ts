export type SpectrumBand = 'left' | 'center-left' | 'center' | 'center-right' | 'right';

export interface SpectrumBandMeta {
  key: SpectrumBand;
  label: string;
  shortLabel: string;
}

export const SPECTRUM_BANDS: readonly SpectrumBandMeta[] = [
  { key: 'left', label: 'Left / Progressive', shortLabel: 'Left' },
  { key: 'center-left', label: 'Center-Left', shortLabel: 'Center-Left' },
  { key: 'center', label: 'Center / Independent', shortLabel: 'Independent' },
  { key: 'center-right', label: 'Center-Right', shortLabel: 'Center-Right' },
  { key: 'right', label: 'Right / Conservative', shortLabel: 'Right' },
] as const;

export interface SpectrumPollOption {
  id: string;
  label: string;
  byBand: Record<SpectrumBand, number>;
}

export interface SpectrumPoll {
  id: string;
  topic: string;
  question: string;
  context: string;
  options: SpectrumPollOption[];
}

export const SEEDED_SPECTRUM_POLLS: readonly SpectrumPoll[] = [
  {
    id: 'poll-ai-legislation-model',
    topic: 'AI Legislation',
    question: 'What should national & international AI legislation prioritize first?',
    context:
      'Compares downstream high-risk deployment liability + open-weight research safe harbors against pre-release compute licensing or hands-off deregulation.',
    options: [
      {
        id: 'ai-opt-usecase-open',
        label:
          'Audit consequential high-risk deployments + cryptographic provenance + open-weight R&D safe harbor',
        byBand: { left: 68, 'center-left': 82, center: 94, 'center-right': 79, right: 64 },
      },
      {
        id: 'ai-opt-compute-license',
        label: 'Strict pre-deployment government licensing above fixed training-compute thresholds',
        byBand: { left: 52, 'center-left': 41, center: 24, 'center-right': 16, right: 11 },
      },
      {
        id: 'ai-opt-existing-law-only',
        label: 'No new AI statutes; rely strictly on existing tort, antitrust, and fraud courts',
        byBand: { left: 9, 'center-left': 14, center: 26, 'center-right': 48, right: 61 },
      },
    ],
  },
  {
    id: 'poll-bitcoin-pqe-priority',
    topic: 'Bitcoin & Quantum Resilience',
    question: 'How should the Bitcoin ecosystem execute its Post-Quantum Encryption (PQE) & L2 verification transition?',
    context:
      'Evaluates L2 hybrid FIPS 204/205 + ZK batch anchoring paired with opt-in L1 hash-committed vaults versus waiting for an acute CRQC threat.',
    options: [
      {
        id: 'btc-opt-hybrid-l2-vault',
        label:
          'Deploy Hybrid ECC + NIST FIPS 204/205 on L2 with ZK batch anchors now & prepare opt-in L1 P2QRH vaults',
        byBand: { left: 46, 'center-left': 58, center: 88, 'center-right': 84, right: 77 },
      },
      {
        id: 'btc-opt-l1-hard-deadline',
        label: 'Enforce a mandatory L1 flag-day freeze on unmigrated Shor-exposed P2PK outputs by 2030',
        byBand: { left: 31, 'center-left': 29, center: 22, 'center-right': 18, right: 14 },
      },
      {
        id: 'btc-opt-ossify-wait',
        label: 'Keep L1 completely ossified until fault-tolerant quantum hardware exceeds 2,000 logical qubits',
        byBand: { left: 11, 'center-left': 14, center: 19, 'center-right': 28, right: 36 },
      },
    ],
  },
  {
    id: 'poll-legislative-anti-corruption',
    topic: 'Legislative Anti-Corruption',
    question: 'Which structural safeguard would do the most to stop legislative fraud and pork-barrel corruption?',
    context:
      'Measures cross-partisan common ground on procedural transparency before tax dollars leave the Treasury.',
    options: [
      {
        id: 'aud-opt-single-subject-ig',
        label:
          'Enforce single-subject bills, 72-hour machine-readable public diffs, beneficial-owner disclosure & automatic IG audits',
        byBand: { left: 91, 'center-left': 96, center: 108, 'center-right': 99, right: 95 },
      },
      {
        id: 'aud-opt-post-audit-only',
        label: 'Keep omnibus bargaining flexibility and rely on post-enactment Inspector General prosecutions',
        byBand: { left: 18, 'center-left': 24, center: 15, 'center-right': 16, right: 12 },
      },
    ],
  },
  {
    id: 'poll-global-cost-of-living',
    topic: 'Global Cost of Living',
    question: 'What is the highest-impact policy lever to lower housing and essential living costs?',
    context:
      'Tests where left, independent, and right voters converge on supply permitting reform vs. price caps.',
    options: [
      {
        id: 'col-opt-supply-infra',
        label:
          'By-right multifamily housing & energy permitting speedups paired with anti-monopoly grocery/healthcare transparency',
        byBand: { left: 64, 'center-left': 86, center: 92, 'center-right': 81, right: 69 },
      },
      {
        id: 'col-opt-rent-price-caps',
        label: 'Immediate national rent stabilization caps and essential-goods margin ceilings',
        byBand: { left: 79, 'center-left': 42, center: 24, 'center-right': 12, right: 9 },
      },
    ],
  },
] as const;
