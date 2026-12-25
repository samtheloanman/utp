import { describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import { GET, POST } from './route';

describe('/api/autoresearch/bitcoin route', () => {
  it('GET returns Chain 31 deployment ledger, ranked PQE protocols, and UTXO classification', async () => {
    const req = new NextRequest(
      'http://localhost:3000/api/autoresearch/bitcoin?quantumUrgency=90&scriptKind=p2tr&addressReused=false',
    );
    const res = await GET(req);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.deployment.chainId).toBe(31);
    expect(body.deployment.mainnetLive).toBe(false);
    expect(body.evaluation.ranked.length).toBeGreaterThanOrEqual(4);
    expect(body.evaluation.executionRoadmap).toHaveLength(4);
    expect(body.evaluation.executionRoadmap[0].focusArea).toBe('l2-deployment');
    expect(body.utxoExposure.riskLevel).toBe('high');
  });

  it('POST rejects invalid JSON and unknown UTXO script types with 400', async () => {
    const badJson = new NextRequest('http://localhost:3000/api/autoresearch/bitcoin', {
      method: 'POST',
      body: '{not-json',
    });
    expect((await POST(badJson)).status).toBe(400);

    const badScript = new NextRequest('http://localhost:3000/api/autoresearch/bitcoin', {
      method: 'POST',
      body: JSON.stringify({
        weights: { quantumUrgency: 50, hashPowerResilience: 50, bandwidthEfficiency: 50, migrationReadiness: 50 },
        utxo: { scriptKind: 'unknown-script', addressReused: false },
      }),
    });
    expect((await POST(badScript)).status).toBe(400);
  });

  it('POST evaluates custom threat weights and returns deterministic protocol ranking', async () => {
    const req = new NextRequest('http://localhost:3000/api/autoresearch/bitcoin', {
      method: 'POST',
      body: JSON.stringify({
        weights: {
          quantumUrgency: 80,
          hashPowerResilience: 70,
          bandwidthEfficiency: 40,
          migrationReadiness: 30,
        },
        utxo: { scriptKind: 'pq-hybrid-vault', addressReused: false },
      }),
    });
    const res = await POST(req);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.utxoExposure.riskLevel).toBe('quantum-hardened');
    expect(body.evaluation.recommended.weightedScore).toBeGreaterThan(0);
  });

  it('rejects array payloads and non-numeric or out-of-range [0,100] weights at the API edge', async () => {
    const arrayBody = new NextRequest('http://localhost:3000/api/autoresearch/bitcoin', {
      method: 'POST',
      body: JSON.stringify([]),
    });
    expect((await POST(arrayBody)).status).toBe(400);

    const badWeightPost = new NextRequest('http://localhost:3000/api/autoresearch/bitcoin', {
      method: 'POST',
      body: JSON.stringify({
        weights: { quantumUrgency: -15 },
      }),
    });
    expect((await POST(badWeightPost)).status).toBe(400);

    const nanWeightGet = new NextRequest(
      'http://localhost:3000/api/autoresearch/bitcoin?quantumUrgency=not-a-number',
    );
    expect((await GET(nanWeightGet)).status).toBe(400);
  });
});
