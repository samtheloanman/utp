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

export interface BitcoinAutoresearchReport {
  normalizedWeights: AutoresearchWeights;
  recommended: RankedBitcoinProtocol;
  ranked: RankedBitcoinProtocol[];
  synthesis: string;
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

  return {
    normalizedWeights: nw,
    recommended: top,
    ranked,
    synthesis,
  };
}
