import {
  BITCOIN_L2_DEPLOYMENT,
  BITCOIN_PROTOCOL_CANDIDATES,
  type BitcoinProtocolCandidate,
  type UtxoScriptKind,
} from '@/data/bitcoinLayer2Pqe';

export { BITCOIN_L2_DEPLOYMENT };
export type { BitcoinProtocolCandidate, UtxoScriptKind };

export interface UtxoQuantumExposure {
  scriptKind: UtxoScriptKind;
  addressReused: boolean;
  riskLevel: 'critical' | 'high' | 'moderate-transit' | 'quantum-hardened';
  shorExposedAtRest: boolean;
  vulnerabilityWindow: string;
  recommendedAction: string;
}

export interface AutoresearchWeights {
  quantumUrgency: number;
  hashPowerResilience: number;
  bandwidthEfficiency: number;
  migrationReadiness: number;
}

export interface RankedBitcoinProtocol extends BitcoinProtocolCandidate {
  weightedScore: number;
}

export type RoadmapPriorityTrack = 'immediate-priority' | 'accelerated' | 'scheduled';
export type RoadmapFocusArea =
  | 'l2-deployment'
  | 'pqe-transition'
  | 'hashpower-verification'
  | 'mainnet-cutover';

export interface BitcoinRoadmapPhase {
  phase: number;
  id: string;
  title: string;
  horizon: string;
  priorityTrack: RoadmapPriorityTrack;
  focusArea: RoadmapFocusArea;
  objective: string;
  deliverables: readonly string[];
  verificationGate: string;
  targetContractsOrLayers: readonly string[];
}

export interface BitcoinAutoresearchReport {
  normalizedWeights: AutoresearchWeights;
  recommended: RankedBitcoinProtocol;
  ranked: RankedBitcoinProtocol[];
  synthesis: string;
  executionRoadmap: readonly BitcoinRoadmapPhase[];
}

function clampWeight(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, value));
}

function normalizeWeights(raw: AutoresearchWeights): AutoresearchWeights {
  const q = clampWeight(raw.quantumUrgency);
  const h = clampWeight(raw.hashPowerResilience);
  const b = clampWeight(raw.bandwidthEfficiency);
  const m = clampWeight(raw.migrationReadiness);
  const sum = q + h + b + m;

  if (sum === 0) {
    return {
      quantumUrgency: 0.25,
      hashPowerResilience: 0.25,
      bandwidthEfficiency: 0.25,
      migrationReadiness: 0.25,
    };
  }

  return {
    quantumUrgency: q / sum,
    hashPowerResilience: h / sum,
    bandwidthEfficiency: b / sum,
    migrationReadiness: m / sum,
  };
}

export function classifyUtxoQuantumExposure(
  scriptKind: UtxoScriptKind,
  addressReused: boolean,
): UtxoQuantumExposure {
  if (scriptKind === 'pq-hybrid-vault') {
    return {
      scriptKind,
      addressReused,
      riskLevel: 'quantum-hardened',
      shorExposedAtRest: false,
      vulnerabilityWindow: 'Protected against both classical and Shor discrete-log recovery.',
      recommendedAction:
        'Maintain hybrid ECC + NIST FIPS 204/205 verification and avoid nonce or key reuse across chains.',
    };
  }

  if (scriptKind === 'p2pk' || addressReused) {
    return {
      scriptKind,
      addressReused,
      riskLevel: 'critical',
      shorExposedAtRest: true,
      vulnerabilityWindow:
        'Raw secp256k1 public key is permanently visible on-chain; a cryptographically relevant quantum computer (CRQC) can derive the private key offline with no time pressure.',
      recommendedAction:
        'Sweep funds immediately into fresh unexposed hash-locked UTXOs or hybrid PQ commit-reveal vaults.',
    };
  }

  if (scriptKind === 'p2tr') {
    return {
      scriptKind,
      addressReused: false,
      riskLevel: 'high',
      shorExposedAtRest: true,
      vulnerabilityWindow:
        'Taproot (BIP-341) embeds a tweaked 32-byte x-only public key directly in the output script, exposing key-path spends at rest to Shor key recovery.',
      recommendedAction:
        'Disable key-path exposure via PQ hash-committed Tapscript leaves (BIP-360 / P2QRH style) or migrate long-term reserves to hash-locked outputs.',
    };
  }

  return {
    scriptKind,
    addressReused: false,
    riskLevel: 'moderate-transit',
    shorExposedAtRest: false,
    vulnerabilityWindow:
      'Public key is hidden behind SHA-256 + RIPEMD-160 at rest (Grover-resistant), but becomes exposed in the mempool once a spend transaction is broadcast.',
    recommendedAction:
      'Never reuse addresses and adopt two-phase commit-reveal or L2 ZK-batched PQ settlement before mempool-speed CRQCs emerge.',
  };
}

function buildBitcoinExecutionRoadmap(
  nw: AutoresearchWeights,
  top: RankedBitcoinProtocol,
): readonly BitcoinRoadmapPhase[] {
  const pqeTrack: RoadmapPriorityTrack =
    nw.quantumUrgency >= 0.3 || nw.bandwidthEfficiency >= 0.3 ? 'immediate-priority' : 'accelerated';
  const hashTrack: RoadmapPriorityTrack =
    nw.hashPowerResilience >= 0.3 ? 'immediate-priority' : 'accelerated';
  const mainnetTrack: RoadmapPriorityTrack =
    nw.migrationReadiness >= 0.32 ? 'accelerated' : 'scheduled';

  return [
    {
      phase: 1,
      id: 'phase-1-l2-hybrid-verifier',
      title: 'Phase 1 · Audited Chain 31 IPQVerifier & UTXO Shor-Exposure Hygiene',
      horizon: 'Immediate · Rootstock Testnet (Chain 31)',
      priorityTrack: 'immediate-priority',
      focusArea: 'l2-deployment',
      objective:
        'Replace MockDilithium with an audited NIST post-quantum verifier adapter behind GovernancePlugin.castVoteHybrid and eliminate at-rest secp256k1 public-key exposure.',
      deliverables: [
        'Deploy audited IPQVerifier adapter wired into Chain 31 GovernancePlugin enforcing non-downgrade secp256k1 AND FIPS 204/205 hybridVoteDigest checks.',
        'Enforce single-use hash-locked UTXO policy and publish sweep tooling for Shor-exposed legacy P2PK, reused SegWit, and key-path Taproot P2TR outputs.',
        'Execute deterministic replay, domain-separator, and Merkle snapshot stress tests against Chain 31 VoteAnchor.',
      ],
      verificationGate:
        '100% passing Hardhat hybrid-signature non-downgrade invariants and zero deployer admin privileges on UtPTimelock.',
      targetContractsOrLayers: ['GovernancePlugin (Chain 31)', 'VoteAnchor (Chain 31)'],
    },
    {
      phase: 2,
      id: 'phase-2-zk-batch-pqe-rollup',
      title: 'Phase 2 · ZK-Aggregated FIPS 204/205 Witness Compression & Commit-Reveal Vaults',
      horizon: 'Stage 2 · L2 PQ Rollup & Vault Upgrade',
      priorityTrack: pqeTrack,
      focusArea: 'pqe-transition',
      objective:
        top.id === 'rsk-powpeg-merged-mining-baseline'
          ? 'Upgrade the Chain 31 Rootstock IPQVerifier hook to NIST FIPS 204 (ML-DSA) & FIPS 205 (SLH-DSA) witness compression and P2QRH commit-reveal vaults so classical ECDSA accounts transition before CRQCs emerge.'
          : `Operationalize ${top.name} (${top.nistStandards.join(' + ')}) by compressing 2.42 KB–7.85 KB post-quantum witnesses into succinct validity anchors and preventing mempool Shor front-running.`,
      deliverables: [
        'Deploy off-chain PQ signature batch prover aggregating ML-DSA (2.42 KB) and SLH-DSA (7.85 KB) witnesses into succinct STARK/Groth16 validity proofs settled via VoteAnchor.',
        'Stage UtPTimelock governance proposal activating GovernancePlugin.requireHybridAuth once hybrid wallet enrollment clears quorum.',
        'Publish two-phase commit-reveal P2QRH / FIPS 205 hash-only cold-vault scripts so large treasury reserves never expose raw pubkeys in transit.',
      ],
      verificationGate:
        'Amortized on-chain settlement under 300 bytes per civic vote with end-to-end Merkle/ZK inclusion verification on /verify.',
      targetContractsOrLayers: ['UtPTimelock (Chain 31)', 'Off-Chain PQ Batch Prover + P2QRH Vaults'],
    },
    {
      phase: 3,
      id: 'phase-3-hashpower-verification-resilience',
      title: 'Phase 3 · Low-Subsidy Hash-Power Resilience, Transparent STARKs & Stratum V2',
      horizon: 'Stage 3 · Decentralized Transaction Verification',
      priorityTrack: hashTrack,
      focusArea: 'hashpower-verification',
      objective:
        'Sustain censorship-resistant transaction verification and anchor finality as post-halving Bitcoin block subsidies decline and mining pools face consolidation pressure.',
      deliverables: [
        'Integrate AuxPoW merge-mined cumulative-work monitors that dynamically scale VoteAnchor confirmation thresholds during hash-rate drops or L1 fee spikes.',
        'Pair transparent hash-based FRI STARK batch proofs (no trusted setup, quantum-resistant) with Stratum V2 miner-constructed block templates to prevent pool censorship.',
        'Benchmark L2 batch-anchor fee density so aggregated civic and financial settlements contribute sustainable L1 miner fee revenue without pricing out voters.',
      ],
      verificationGate:
        'Censorship-resistant batch settlement verified under simulated pool censorship and 40% hash-rate contraction.',
      targetContractsOrLayers: [
        'Rootstock AuxPoW SPV Finality Monitor',
        'Stratum V2 Job-Declaration & STARK Verifier Layer',
      ],
    },
    {
      phase: 4,
      id: 'phase-4-chain30-mainnet-cutover',
      title: 'Phase 4 · Independent Security Audit, Timelock Ceremony & Chain 30 Mainnet Cutover',
      horizon: 'Stage 4 · Rootstock Mainnet (Chain 30) Production Gate',
      priorityTrack: mainnetTrack,
      focusArea: 'mainnet-cutover',
      objective:
        'Satisfy every THREAT_MODEL.md Phase 3 security gate before promoting UtP governance and post-quantum vote anchoring from Chain 31 Testnet to Chain 30 Mainnet.',
      deliverables: [
        'Complete independent external audit covering DAO, GovernancePlugin, UtPTimelock, Treasury, VoteAnchor, and the production IPQVerifier circuit.',
        'Execute deterministic Chain 30 Mainnet deployment ceremony revoking deployer ROOT_PERMISSION_ID and vesting sole upgrade authority in UtPTimelock + emergency guardian multisig.',
        'Enable continuous automated cross-audit reconciling PostgreSQL vote_events SHA-256 chains against Chain 30 VoteAnchor Merkle roots.',
      ],
      verificationGate:
        'Signed external audit report with 0 severe/high findings and publicly verifiable zero-privilege deployer state on Chain 30.',
      targetContractsOrLayers: ['DAO & Treasury Suite', 'Rootstock Mainnet (Chain 30) Settlement'],
    },
  ];
}

export function evaluateBitcoinProtocols(
  weights: AutoresearchWeights = {
    quantumUrgency: 35,
    hashPowerResilience: 25,
    bandwidthEfficiency: 20,
    migrationReadiness: 20,
  },
): BitcoinAutoresearchReport {
  const nw = normalizeWeights(weights);

  const ranked: RankedBitcoinProtocol[] = BITCOIN_PROTOCOL_CANDIDATES.map((candidate) => {
    const rawScore =
      candidate.scores.quantumSecurity * nw.quantumUrgency +
      candidate.scores.hashPowerResilience * nw.hashPowerResilience +
      candidate.scores.bandwidthEfficiency * nw.bandwidthEfficiency +
      candidate.scores.migrationReadiness * nw.migrationReadiness;

    return {
      ...candidate,
      weightedScore: Math.round(rawScore * 10) / 10,
    };
  }).sort((a, b) => b.weightedScore - a.weightedScore);

  const top = ranked[0];
  const runnerUp = ranked[1];
  const synthesis = `Top architecture (${top.weightedScore}/100): ${top.name} — leads ${runnerUp.name} (${runnerUp.weightedScore}/100) by combining ${top.nistStandards.join(' + ')} with ${top.verificationMechanism.toLowerCase()}`;
  const executionRoadmap = buildBitcoinExecutionRoadmap(nw, top);

  return {
    normalizedWeights: nw,
    recommended: top,
    ranked,
    synthesis,
    executionRoadmap,
  };
}
