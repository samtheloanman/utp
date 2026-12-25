import rskTestnet from '../../deployments/rskTestnet.json';

export type UtxoScriptKind = 'p2pk' | 'p2pkh' | 'p2wpkh' | 'p2wsh' | 'p2tr' | 'pq-hybrid-vault';

export interface BitcoinL2DeploymentLedger {
  networkName: string;
  chainId: number;
  mainnetChainId: number;
  mainnetLive: boolean;
  deployedAtIso: string;
  deploymentBlock: number;
  contracts: {
    DAO: string;
    UTPToken: string;
    UtPTimelock: string;
    GovernancePlugin: string;
    Treasury: string;
    PluginRegistry: string;
    AppConfig: string;
    VoteAnchor: string;
  };
  mainnetGates: readonly {
    id: string;
    gate: string;
    status: 'verified-testnet' | 'gated-audit' | 'gated-pqe';
    detail: string;
  }[];
}

export interface BitcoinProtocolCandidate {
  id: string;
  name: string;
  layer: string;
  summary: string;
  nistStandards: readonly string[];
  verificationMechanism: string;
  signatureFootprint: string;
  scores: {
    quantumSecurity: number;
    hashPowerResilience: number;
    bandwidthEfficiency: number;
    migrationReadiness: number;
  };
  tradeoffs: {
    strength: string;
    constraint: string;
  };
  primaryCitationUrl: string;
}

export const BITCOIN_L2_DEPLOYMENT: BitcoinL2DeploymentLedger = {
  networkName: 'Rootstock (RSK) Bitcoin Merge-Mined Testnet',
  chainId: rskTestnet.chainId,
  mainnetChainId: 30,
  mainnetLive: false,
  deployedAtIso: rskTestnet.deployedAt,
  deploymentBlock: rskTestnet.blockNumber,
  contracts: { ...rskTestnet.contracts },
  mainnetGates: [
    {
      id: 'gate-timelock-invariants',
      gate: 'Deployer Zero-Privilege & UtPTimelock Root Ownership',
      status: 'verified-testnet',
      detail:
        'Verified at Chain 31 block 8,318,791: deployer ROOT revoked, Timelock admin renounced, VoteAnchor Merkle snapshots live.',
    },
    {
      id: 'gate-pq-verifier',
      gate: 'Production Post-Quantum Verifier (Replace MockDilithium / Unaudited ZKNOX)',
      status: 'gated-pqe',
      detail:
        'GovernancePlugin enforces IPQVerifier via castVoteHybrid & hybridVoteDigest, but requireHybridAuth remains off until an audited FIPS 204/205 or ZK-aggregated verifier is deployed.',
    },
    {
      id: 'gate-zk-batch-settlement',
      gate: 'ZK-Aggregated PQ Signature Rollup to Compress 2.4KB–8KB Witness Cost',
      status: 'gated-pqe',
      detail:
        'Direct EVM verification of ML-DSA costs ~0.5M–2M gas; batching PQ signatures off-chain into a single STARK/Groth16 validity proof anchored via VoteAnchor preserves sub-cent civic throughput.',
    },
    {
      id: 'gate-external-audit',
      gate: 'Independent Smart Contract & Multisig Guardian Audit Before Chain 30 Mainnet',
      status: 'gated-audit',
      detail:
        'Required by THREAT_MODEL.md Phase 3 gate before migrating from Rootstock Testnet (Chain 31) to Rootstock Mainnet (Chain 30).',
    },
  ],
};

export const BITCOIN_PROTOCOL_CANDIDATES: readonly BitcoinProtocolCandidate[] = [
  {
    id: 'utp-hybrid-pq-zk-anchor',
    name: 'Hybrid secp256k1 + ML-DSA (FIPS 204) L2 Account Abstraction with ZK Batch Anchoring',
    layer: 'UtP Rootstock L2 + ZK Validity Anchor',
    summary:
      'Pairs EVM secp256k1 signatures with NIST FIPS 204 (ML-DSA / Dilithium) keys behind UtP IPQVerifier, aggregating 2.42 KB PQ signatures into succinct validity proofs settled on Bitcoin L2/L1 via VoteAnchor.',
    nistStandards: ['FIPS 204 (ML-DSA)', 'SHA-256 / Keccak-256 Merkle Anchor'],
    verificationMechanism:
      'Hybrid non-downgrade check (ECC AND PQ must verify) + recursive STARK/Groth16 batch proof verification.',
    signatureFootprint: '~2,420 B off-chain -> ~128–256 B amortized on-chain batch proof',
    scores: {
      quantumSecurity: 95,
      hashPowerResilience: 86,
      bandwidthEfficiency: 90,
      migrationReadiness: 88,
    },
    tradeoffs: {
      strength:
        'Immediate deployment path on EVM-compatible Bitcoin L2 without waiting for a contentious Bitcoin L1 consensus fork.',
      constraint:
        'Requires audited PQ circuit prover and periodic L1 checkpoint finality monitoring.',
    },
    primaryCitationUrl: 'https://csrc.nist.gov/pubs/fips/204/final',
  },
  {
    id: 'bip360-p2qrh-slhdsa-vault',
    name: 'Hash-Based SLH-DSA (FIPS 205) Pay-to-Quantum-Resistant-Hash Commit-Reveal Vaults',
    layer: 'Bitcoin L1 Soft-Fork + L2 Escape Hatch',
    summary:
      'Replaces exposed Taproot x-only public keys with hash-only witness commitments backed by stateless hash-based signatures (FIPS 205 / SPHINCS+) and commit-reveal mempool front-running protection.',
    nistStandards: ['FIPS 205 (SLH-DSA / SPHINCS+)', 'SHA-256 Only Assumption'],
    verificationMechanism:
      'Conservative hash-only cryptographic assumption (no lattice assumptions) + two-phase commit-reveal spend to neutralize mempool Shor attacks.',
    signatureFootprint: '~7,856 B (SLH-DSA-128s) witness data on L1',
    scores: {
      quantumSecurity: 99,
      hashPowerResilience: 74,
      bandwidthEfficiency: 48,
      migrationReadiness: 62,
    },
    tradeoffs: {
      strength:
        'Strongest cryptographic conservatism: relies strictly on hash preimage/second-preimage resistance.',
      constraint:
        '7.8 KB+ signatures reduce L1 block transaction capacity ~10x unless reserved for cold vaults and L2 bridge settlements.',
    },
    primaryCitationUrl: 'https://csrc.nist.gov/pubs/fips/205/final',
  },
  {
    id: 'zk-stark-validity-rollup-stratumv2',
    name: 'Post-Quantum ZK-STARK Validity Rollup + Stratum V2 Decentralized Mining Templates',
    layer: 'Bitcoin L1 Covenant / BitVM2 + Decentralized Hash-Power Layer',
    summary:
      'Addresses both quantum signature risk and declining L1 block-subsidy hash power by verifying transparent hash-based STARK state transitions while miners negotiate block templates via Stratum V2.',
    nistStandards: ['Transparent Hash-Based FRI STARKs', 'Stratum V2 Authenticated Channels'],
    verificationMechanism:
      'Hash-based STARK proof verification (quantum-safe, no trusted setup) + miner-constructed templates to resist pool censorship under lower hash-rate margins.',
    signatureFootprint: '~45–100 KB per batch proof amortized across thousands of L2 txns',
    scores: {
      quantumSecurity: 93,
      hashPowerResilience: 96,
      bandwidthEfficiency: 88,
      migrationReadiness: 66,
    },
    tradeoffs: {
      strength:
        'Directly reinforces Bitcoin L1 fee sustainability and anti-censorship even if post-halving hash power consolidates.',
      constraint:
        'Full non-interactive L1 STARK verification benefits from covenant/OP_CAT upgrades beyond optimistic BitVM2 challenge games.',
    },
    primaryCitationUrl: 'https://stratumprotocol.org/',
  },
  {
    id: 'rsk-powpeg-merged-mining-baseline',
    name: 'Merge-Mined Rootstock Powpeg Baseline (Current Chain 31 Architecture)',
    layer: 'Rootstock Bitcoin L2 (Merge-Mined)',
    summary:
      'Inherits >50% of Bitcoin SHA-256 miner hash power at near-zero marginal energy cost via AuxPoW merge-mining, anchoring civic vote Merkle roots on-chain today while preparing IPQVerifier upgrade.',
    nistStandards: ['SHA-256 AuxPoW Merge-Mining', 'ECDSA secp256k1 + IPQVerifier Hook'],
    verificationMechanism:
      'SPV AuxPoW Bitcoin work proofs + hardware-HSM Powpeg federation + UtPTimelock & VoteAnchor.',
    signatureFootprint: '65 B ECDSA signature + 32 B Merkle anchor root',
    scores: {
      quantumSecurity: 52,
      hashPowerResilience: 89,
      bandwidthEfficiency: 95,
      migrationReadiness: 98,
    },
    tradeoffs: {
      strength:
        'Production-proven EVM compatibility and merge-mined SHA-256 security already running UtP contracts on Chain 31.',
      constraint:
        'Standard secp256k1 accounts and Powpeg federation keys remain quantum-vulnerable until upgraded to hybrid PQ threshold/verifier schemes.',
    },
    primaryCitationUrl: 'https://dev.rootstock.io/',
  },
] as const;
