import { describe, expect, it } from 'vitest';
import {
  BITCOIN_L2_DEPLOYMENT,
  classifyUtxoQuantumExposure,
  evaluateBitcoinProtocols,
} from './bitcoinAutoresearch';

describe('Bitcoin L2 deployment telemetry, PQE exposure, and AutoResearch scorer', () => {
  it('exposes verified Rootstock Testnet (Chain 31) contract telemetry without claiming Mainnet is live', () => {
    expect(BITCOIN_L2_DEPLOYMENT.chainId).toBe(31);
    expect(BITCOIN_L2_DEPLOYMENT.mainnetLive).toBe(false);
    expect(BITCOIN_L2_DEPLOYMENT.contracts.DAO).toBe('0xda0839a871c0D882669a689ad847562f9Bc0cfE4');
    expect(BITCOIN_L2_DEPLOYMENT.contracts.GovernancePlugin).toBe(
      '0x0437E78E9217DA39C4e8c1a36fDCE45A746a948F',
    );
    expect(BITCOIN_L2_DEPLOYMENT.contracts.VoteAnchor).toBe(
      '0x6aC26Fe5F1e5802203431366E0F9F8e39026e703',
    );
    expect(BITCOIN_L2_DEPLOYMENT.mainnetGates.length).toBeGreaterThanOrEqual(4);
  });

  it('classifies UTXO quantum vulnerability accurately across script types and key-reuse states', () => {
    const p2pk = classifyUtxoQuantumExposure('p2pk', true);
    expect(p2pk.riskLevel).toBe('critical');
    expect(p2pk.shorExposedAtRest).toBe(true);

    const taproot = classifyUtxoQuantumExposure('p2tr', false);
    expect(taproot.riskLevel).toBe('high');
    expect(taproot.shorExposedAtRest).toBe(true);

    const freshSegwit = classifyUtxoQuantumExposure('p2wpkh', false);
    expect(freshSegwit.riskLevel).toBe('moderate-transit');
    expect(freshSegwit.shorExposedAtRest).toBe(false);

    const reusedSegwit = classifyUtxoQuantumExposure('p2wpkh', true);
    expect(reusedSegwit.riskLevel).toBe('critical');
    expect(reusedSegwit.shorExposedAtRest).toBe(true);

    const hybridVault = classifyUtxoQuantumExposure('pq-hybrid-vault', false);
    expect(hybridVault.riskLevel).toBe('quantum-hardened');
    expect(hybridVault.shorExposedAtRest).toBe(false);
  });

  it('handles zero, negative, and extreme threat weights without NaN and shifts protocol rankings', () => {
    const zeroResult = evaluateBitcoinProtocols({
      quantumUrgency: 0,
      hashPowerResilience: 0,
      bandwidthEfficiency: 0,
      migrationReadiness: 0,
    });
    expect(zeroResult.ranked.length).toBeGreaterThanOrEqual(4);
    for (const item of zeroResult.ranked) {
      expect(Number.isFinite(item.weightedScore)).toBe(true);
      expect(item.weightedScore).toBeGreaterThanOrEqual(0);
      expect(item.weightedScore).toBeLessThanOrEqual(100);
    }

    const quantumMax = evaluateBitcoinProtocols({
      quantumUrgency: 100,
      hashPowerResilience: 0,
      bandwidthEfficiency: 0,
      migrationReadiness: 0,
    });
    expect(quantumMax.recommended.id).toBe('bip360-p2qrh-slhdsa-vault');

    const balancedQuantumL2 = evaluateBitcoinProtocols({
      quantumUrgency: 45,
      hashPowerResilience: 20,
      bandwidthEfficiency: 20,
      migrationReadiness: 15,
    });
    expect(balancedQuantumL2.recommended.id).toBe('utp-hybrid-pq-zk-anchor');

    const hashPowerMax = evaluateBitcoinProtocols({
      quantumUrgency: 5,
      hashPowerResilience: 100,
      bandwidthEfficiency: 5,
      migrationReadiness: 0,
    });
    expect(hashPowerMax.recommended.id).toBe('zk-stark-validity-rollup-stratumv2');

    const migrationOnly = evaluateBitcoinProtocols({
      quantumUrgency: 0,
      hashPowerResilience: 0,
      bandwidthEfficiency: 10,
      migrationReadiness: 100,
    });
    expect(migrationOnly.recommended.id).toBe('rsk-powpeg-merged-mining-baseline');
    const migrationPhase2 = migrationOnly.executionRoadmap.find(
      (p) => p.focusArea === 'pqe-transition',
    )!;
    expect(migrationPhase2.objective).toMatch(/FIPS 204|FIPS 205|post-quantum/i);
    expect(migrationPhase2.objective).not.toMatch(
      /Operationalize Merge-Mined Rootstock Powpeg Baseline.*by compressing/i,
    );

    const clamped = evaluateBitcoinProtocols({
      quantumUrgency: -50,
      hashPowerResilience: 999,
      bandwidthEfficiency: Number.NaN,
      migrationReadiness: 50,
    });
    expect(Number.isFinite(clamped.recommended.weightedScore)).toBe(true);
  });

  it('synthesizes a structured 4-phase execution roadmap covering L2 completion, PQE transition, hash-power verification, and Chain 30 Mainnet cutover', () => {
    const quantumHeavy = evaluateBitcoinProtocols({
      quantumUrgency: 85,
      hashPowerResilience: 15,
      bandwidthEfficiency: 20,
      migrationReadiness: 15,
    });

    expect(quantumHeavy.executionRoadmap).toHaveLength(4);
    expect(quantumHeavy.executionRoadmap.map((p) => p.focusArea)).toEqual([
      'l2-deployment',
      'pqe-transition',
      'hashpower-verification',
      'mainnet-cutover',
    ]);
    for (const phase of quantumHeavy.executionRoadmap) {
      expect(phase.deliverables.length).toBeGreaterThanOrEqual(3);
      expect(phase.verificationGate.length).toBeGreaterThan(15);
      expect(phase.targetContractsOrLayers.length).toBeGreaterThan(0);
    }

    const pqePhase = quantumHeavy.executionRoadmap.find((p) => p.focusArea === 'pqe-transition')!;
    expect(pqePhase.priorityTrack).toBe('immediate-priority');

    const hashHeavy = evaluateBitcoinProtocols({
      quantumUrgency: 10,
      hashPowerResilience: 90,
      bandwidthEfficiency: 10,
      migrationReadiness: 10,
    });
    const hashPhase = hashHeavy.executionRoadmap.find(
      (p) => p.focusArea === 'hashpower-verification',
    )!;
    expect(hashPhase.priorityTrack).toBe('immediate-priority');
    expect(hashPhase.deliverables.join(' ')).toMatch(/Stratum V2|STARK|AuxPoW/i);
  });
});
