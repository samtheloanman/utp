import { NextRequest, NextResponse } from 'next/server';
import {
  BITCOIN_L2_DEPLOYMENT,
  classifyUtxoQuantumExposure,
  evaluateBitcoinProtocols,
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

function isUtxoScriptKind(val: unknown): val is UtxoScriptKind {
  return typeof val === 'string' && VALID_SCRIPTS.includes(val as UtxoScriptKind);
}

function parseWeight(raw: string | null, fallback: number): number {
  if (raw === null || raw === '') return fallback;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export async function GET(req: NextRequest) {
  const sp = new URL(req.url).searchParams;
  const scriptParam = sp.get('scriptKind') ?? 'p2wpkh';
  if (!isUtxoScriptKind(scriptParam)) {
    return NextResponse.json({ error: 'Invalid scriptKind query parameter' }, { status: 400 });
  }

  const evaluation = evaluateBitcoinProtocols({
    quantumUrgency: parseWeight(sp.get('quantumUrgency'), 35),
    hashPowerResilience: parseWeight(sp.get('hashPowerResilience'), 25),
    bandwidthEfficiency: parseWeight(sp.get('bandwidthEfficiency'), 20),
    migrationReadiness: parseWeight(sp.get('migrationReadiness'), 20),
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
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Request body must be a JSON object' }, { status: 400 });
  }

  const payload = body as {
    weights?: Record<string, unknown>;
    utxo?: { scriptKind?: unknown; addressReused?: unknown };
  };

  const scriptRaw = payload.utxo?.scriptKind ?? 'p2wpkh';
  if (!isUtxoScriptKind(scriptRaw)) {
    return NextResponse.json(
      { error: `scriptKind must be one of: ${VALID_SCRIPTS.join(', ')}` },
      { status: 400 },
    );
  }

  const w = payload.weights ?? {};
  const evaluation = evaluateBitcoinProtocols({
    quantumUrgency: typeof w.quantumUrgency === 'number' ? w.quantumUrgency : 35,
    hashPowerResilience: typeof w.hashPowerResilience === 'number' ? w.hashPowerResilience : 25,
    bandwidthEfficiency: typeof w.bandwidthEfficiency === 'number' ? w.bandwidthEfficiency : 20,
    migrationReadiness: typeof w.migrationReadiness === 'number' ? w.migrationReadiness : 20,
  });
  const utxoExposure = classifyUtxoQuantumExposure(
    scriptRaw,
    Boolean(payload.utxo?.addressReused),
  );

  return NextResponse.json({
    deployment: BITCOIN_L2_DEPLOYMENT,
    evaluation,
    utxoExposure,
  });
}
