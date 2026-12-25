import { NextRequest, NextResponse } from 'next/server';
import { guardRequest } from '@/lib/edgeGuard';
import {
  buildCollisionFreeDebateId,
  computeOpinionShift,
  getActiveDebatesStore,
  recordDebateStanceInMemory,
  setActiveDebatesStore,
  validateDebateArgumentInput,
  validateNewDebateInput,
  type HostedDebate,
} from '@/lib/civic/debateArena';
import {
  attachCivicVoterCookie,
  createCivicDbClient,
  hasLiveSupabaseEnv,
  resolveCivicVoterToken,
} from '@/lib/civic/voterSession';

const MAX_HOSTED_DEBATES = 60;
const MAX_ARGS_PER_DEBATE = 50;

function serializeDebate(debate: HostedDebate) {
  return {
    ...debate,
    opinionShift: computeOpinionShift(debate.preTally, debate.postTally),
  };
}

function mapRpcError(error: { code?: string; message?: string }): NextResponse {
  if (error.code === 'P0002') {
    return NextResponse.json({ error: 'Hosted debate not found' }, { status: 404 });
  }
  if (error.code === '54000') {
    return NextResponse.json(
      { error: error.message || 'Rate or argument limit reached. Try again later.' },
      { status: 429 },
    );
  }
  if (error.code === '22023') {
    return NextResponse.json({ error: error.message || 'Invalid debate input' }, { status: 400 });
  }
  console.error('debates rpc error', { code: error.code, message: error.message });
  return NextResponse.json({ error: 'Debate service unavailable' }, { status: 500 });
}

async function handleHostDebate(req: NextRequest, payload: Record<string, unknown>) {
  const validated = validateNewDebateInput(payload);
  if (!validated.ok) {
    return NextResponse.json({ error: validated.error }, { status: 400 });
  }
  const v = validated.value;

  if (hasLiveSupabaseEnv()) {
    const { client } = await createCivicDbClient(req);
    const { data, error } = await client.rpc('create_hosted_debate', {
      p_title: v.title,
      p_resolution: v.resolution,
      p_category: v.category,
      p_format: v.format,
      p_opening_for: v.openingFor,
      p_opening_for_url: v.openingForUrl,
      p_opening_against: v.openingAgainst,
      p_opening_against_url: v.openingAgainstUrl,
      p_for_source_name: v.forSource.sourceName,
      p_for_bias: v.forSource.bias,
      p_for_factuality: v.forSource.factuality,
      p_for_is_primary: v.forSource.isPrimaryRecord,
      p_against_source_name: v.againstSource.sourceName,
      p_against_bias: v.againstSource.bias,
      p_against_factuality: v.againstSource.factuality,
      p_against_is_primary: v.againstSource.isPrimaryRecord,
    });
    if (error) return mapRpcError(error as { code?: string; message?: string });
    return NextResponse.json(
      { debate: serializeDebate(data as HostedDebate), voteMode: 'off-chain-sentiment' },
      { status: 201 },
    );
  }

  const activeDebates = getActiveDebatesStore();
  const now = new Date().toISOString();
  const id = buildCollisionFreeDebateId(v.title);

  const created: HostedDebate = {
    id,
    title: v.title,
    resolution: v.resolution,
    category: v.category,
    format: v.format,
    status: 'open',
    preTally: { for: 0, against: 0, unsure: 0 },
    postTally: { for: 0, against: 0, unsure: 0 },
    createdAt: now,
    isSeeded: false,
    arguments: [
      {
        id: `${id}-arg-1`,
        side: 'for',
        roundLabel: 'Opening · For',
        speaker: 'Debate Host (Affirmative)',
        role: 'Opening Thesis',
        claim: v.openingFor,
        sourceUrl: v.openingForUrl,
        citation: v.forSource,
        createdAt: now,
      },
      {
        id: `${id}-arg-2`,
        side: 'against',
        roundLabel: 'Opening · Against',
        speaker: 'Debate Host (Opposition)',
        role: 'Counter-Thesis',
        claim: v.openingAgainst,
        sourceUrl: v.openingAgainstUrl,
        citation: v.againstSource,
        createdAt: now,
      },
    ],
  };

  setActiveDebatesStore([created, ...activeDebates].slice(0, MAX_HOSTED_DEBATES));
  return NextResponse.json(
    { debate: serializeDebate(created), voteMode: 'off-chain-sentiment' },
    { status: 201 },
  );
}

async function handleAddArgument(req: NextRequest, payload: Record<string, unknown>) {
  const validated = validateDebateArgumentInput(payload);
  if (!validated.ok) {
    return NextResponse.json({ error: validated.error }, { status: 400 });
  }
  const v = validated.value;

  if (hasLiveSupabaseEnv()) {
    const { client } = await createCivicDbClient(req);
    const { data, error } = await client.rpc('add_hosted_debate_argument', {
      p_debate_id: v.debateId,
      p_side: v.side,
      p_speaker: v.speaker,
      p_claim: v.claim,
      p_source_url: v.sourceUrl,
      p_source_name: v.citation.sourceName,
      p_source_bias: v.citation.bias,
      p_source_factuality: v.citation.factuality,
      p_is_primary_record: v.citation.isPrimaryRecord,
    });
    if (error) return mapRpcError(error as { code?: string; message?: string });
    const updated = data as HostedDebate;
    const latestArg = updated.arguments[updated.arguments.length - 1];
    return NextResponse.json(
      { debate: serializeDebate(updated), argument: latestArg, voteMode: 'off-chain-sentiment' },
      { status: 201 },
    );
  }

  const activeDebates = getActiveDebatesStore();
  const target = activeDebates.find((d) => d.id === v.debateId);
  if (!target) {
    return NextResponse.json({ error: 'Hosted debate not found' }, { status: 404 });
  }
  if (target.arguments.length >= MAX_ARGS_PER_DEBATE) {
    return NextResponse.json({ error: 'Debate argument limit reached' }, { status: 409 });
  }

  const roundPrefix =
    v.side === 'for' ? 'Rebuttal · For' : v.side === 'against' ? 'Rebuttal · Against' : 'Synthesis';
  const argument = {
    id: `${target.id}-arg-${globalThis.crypto.randomUUID().replace(/-/g, '').slice(0, 8)}`,
    side: v.side,
    roundLabel: roundPrefix,
    speaker: v.speaker,
    role: 'Cited Contribution',
    claim: v.claim,
    sourceUrl: v.sourceUrl,
    citation: v.citation,
    createdAt: new Date().toISOString(),
  };

  const updated: HostedDebate = {
    ...target,
    arguments: [...target.arguments, argument],
  };
  setActiveDebatesStore(activeDebates.map((d) => (d.id === target.id ? updated : d)));

  return NextResponse.json(
    { debate: serializeDebate(updated), argument, voteMode: 'off-chain-sentiment' },
    { status: 201 },
  );
}

async function handleRecordStance(req: NextRequest, payload: Record<string, unknown>) {
  const debateId = typeof payload.debateId === 'string' ? payload.debateId.trim() : '';
  const phase = payload.phase;
  const choice = payload.choice;

  if (phase !== 'pre' && phase !== 'post') {
    return NextResponse.json({ error: 'phase must be pre or post' }, { status: 400 });
  }
  if (choice !== 'for' && choice !== 'against' && choice !== 'unsure') {
    return NextResponse.json({ error: 'choice must be for, against, or unsure' }, { status: 400 });
  }

  const { voterToken, shouldSetCookie } = resolveCivicVoterToken(req);

  if (hasLiveSupabaseEnv()) {
    const { client, userId } = await createCivicDbClient(req);
    const { data, error } = await client.rpc('record_hosted_debate_stance', {
      p_debate_id: debateId,
      p_phase: phase,
      p_choice: choice,
      p_voter_token: voterToken,
    });
    if (error) return mapRpcError(error as { code?: string; message?: string });
    const res = NextResponse.json({
      debate: serializeDebate(data as HostedDebate),
      voteMode: 'off-chain-sentiment',
    });
    return userId ? res : attachCivicVoterCookie(res, voterToken, shouldSetCookie);
  }

  const updated = recordDebateStanceInMemory(
    getActiveDebatesStore(),
    debateId,
    phase,
    choice,
    voterToken,
  );
  if (!updated) {
    return NextResponse.json({ error: 'Hosted debate not found' }, { status: 404 });
  }

  const res = NextResponse.json({
    debate: serializeDebate(updated),
    voteMode: 'off-chain-sentiment',
  });
  return attachCivicVoterCookie(res, voterToken, shouldSetCookie);
}

export async function GET() {
  if (hasLiveSupabaseEnv()) {
    try {
      const { client } = await createCivicDbClient();
      const { data, error } = await client.rpc('list_hosted_debates');
      if (!error && Array.isArray(data) && data.length > 0) {
        return NextResponse.json({
          debates: (data as HostedDebate[]).map(serializeDebate),
          voteMode: 'off-chain-sentiment',
        });
      }
    } catch (err) {
      console.warn('debates rpc fallback to seeded store', String(err));
    }
  }

  return NextResponse.json({
    debates: getActiveDebatesStore().map(serializeDebate),
    voteMode: 'off-chain-sentiment',
  });
}

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return NextResponse.json({ error: 'Payload must be a JSON object' }, { status: 400 });
  }

  const payload = body as Record<string, unknown>;
  const guardRule = payload.action === 'stance' ? 'vote' : 'propose';
  const blocked = await guardRequest(req, guardRule);
  if (blocked) return blocked;

  if (payload.action === 'host') return handleHostDebate(req, payload);
  if (payload.action === 'argument') return handleAddArgument(req, payload);
  if (payload.action === 'stance') return handleRecordStance(req, payload);

  return NextResponse.json(
    { error: 'action must be host, argument, or stance' },
    { status: 400 },
  );
}
