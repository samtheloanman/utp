import { NextRequest, NextResponse } from 'next/server';
import { guardRequest } from '@/lib/edgeGuard';
import {
  BITCOIN_L2_DEPLOYMENT,
  classifyUtxoQuantumExposure,
  evaluateBitcoinProtocols,
  type AutoresearchWeights,
  type UtxoScriptKind,
} from '@/lib/civic/bitcoinAutoresearch';

const VALID_SCRIPTS: readonly UtxoScriptKind[] = [
  'p2pk',
  'p2pkh',
  'p2wpkh',
  'p2wsh',
  'p2tr',
  'pq-hybrid-vault',
];

const DEFAULT_WEIGHTS: AutoresearchWeights = {
  quantumUrgency: 35,
  hashPowerResilience: 25,
  bandwidthEfficiency: 20,
  migrationReadiness: 20,
};

function isUtxoScriptKind(val: unknown): val is UtxoScriptKind {
  return typeof val === 'string' && VALID_SCRIPTS.includes(val as UtxoScriptKind);
}

function parseQueryWeight(raw: string | null, fallback: number): number | null {
  if (raw === null || raw === '') return fallback;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100) return null;
  return parsed;
}

function parseBodyWeight(raw: unknown, fallback: number): number | null {
  if (raw === undefined) return fallback;
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < 0 || raw > 100) return null;
  return raw;
}

export async function GET(req: NextRequest) {
  const sp = new URL(req.url).searchParams;
  const scriptParam = sp.get('scriptKind') ?? 'p2wpkh';
  if (!isUtxoScriptKind(scriptParam)) {
    return NextResponse.json({ error: 'Invalid scriptKind query parameter' }, { status: 400 });
  }

  const quantumUrgency = parseQueryWeight(sp.get('quantumUrgency'), DEFAULT_WEIGHTS.quantumUrgency);
  const hashPowerResilience = parseQueryWeight(
    sp.get('hashPowerResilience'),
    DEFAULT_WEIGHTS.hashPowerResilience,
  );
  const bandwidthEfficiency = parseQueryWeight(
    sp.get('bandwidthEfficiency'),
    DEFAULT_WEIGHTS.bandwidthEfficiency,
  );
  const migrationReadiness = parseQueryWeight(
    sp.get('migrationReadiness'),
    DEFAULT_WEIGHTS.migrationReadiness,
  );

  if (
    quantumUrgency === null ||
    hashPowerResilience === null ||
    bandwidthEfficiency === null ||
    migrationReadiness === null
  ) {
    return NextResponse.json(
      { error: 'Weights must be finite numbers between 0 and 100' },
      { status: 400 },
    );
  }

  const evaluation = evaluateBitcoinProtocols({
    quantumUrgency,
    hashPowerResilience,
    bandwidthEfficiency,
    migrationReadiness,
  });
  const addressReused = sp.get('addressReused') === 'true';
  const utxoExposure = classifyUtxoQuantumExposure(scriptParam, addressReused);

  return NextResponse.json({
    deployment: BITCOIN_L2_DEPLOYMENT,
    evaluation,
    utxoExposure,
  });
}

export async function POST(req: NextRequest) {
  const blocked = await guardRequest(req, 'propose');
  if (blocked) return blocked;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return NextResponse.json({ error: 'Request body must be a JSON object' }, { status: 400 });
  }

  const payload = body as {
    weights?: unknown;
    utxo?: unknown;
  };

  if (
    payload.weights !== undefined &&
    (!payload.weights || typeof payload.weights !== 'object' || Array.isArray(payload.weights))
  ) {
    return NextResponse.json({ error: 'weights must be a JSON object' }, { status: 400 });
  }
  if (
    payload.utxo !== undefined &&
    (!payload.utxo || typeof payload.utxo !== 'object' || Array.isArray(payload.utxo))
  ) {
    return NextResponse.json({ error: 'utxo must be a JSON object' }, { status: 400 });
  }

  const utxoObj = (payload.utxo ?? {}) as { scriptKind?: unknown; addressReused?: unknown };
  const scriptRaw = utxoObj.scriptKind ?? 'p2wpkh';
  if (!isUtxoScriptKind(scriptRaw)) {
    return NextResponse.json(
      { error: `scriptKind must be one of: ${VALID_SCRIPTS.join(', ')}` },
      { status: 400 },
    );
  }

  const w = (payload.weights ?? {}) as Record<string, unknown>;
  const quantumUrgency = parseBodyWeight(w.quantumUrgency, DEFAULT_WEIGHTS.quantumUrgency);
  const hashPowerResilience = parseBodyWeight(
    w.hashPowerResilience,
    DEFAULT_WEIGHTS.hashPowerResilience,
  );
  const bandwidthEfficiency = parseBodyWeight(
    w.bandwidthEfficiency,
    DEFAULT_WEIGHTS.bandwidthEfficiency,
  );
  const migrationReadiness = parseBodyWeight(
    w.migrationReadiness,
    DEFAULT_WEIGHTS.migrationReadiness,
  );

  if (
    quantumUrgency === null ||
    hashPowerResilience === null ||
    bandwidthEfficiency === null ||
    migrationReadiness === null
  ) {
    return NextResponse.json(
      { error: 'Each weight must be a finite number between 0 and 100' },
      { status: 400 },
    );
  }

  const evaluation = evaluateBitcoinProtocols({
    quantumUrgency,
    hashPowerResilience,
    bandwidthEfficiency,
    migrationReadiness,
  });
  const utxoExposure = classifyUtxoQuantumExposure(scriptRaw, Boolean(utxoObj.addressReused));

  return NextResponse.json({
    deployment: BITCOIN_L2_DEPLOYMENT,
    evaluation,
    utxoExposure,
  });
}
