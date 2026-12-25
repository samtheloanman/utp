import { NextRequest, NextResponse } from 'next/server';
import { guardRequest } from '@/lib/edgeGuard';
import {
  computeOpinionShift,
  getActiveDebatesStore,
  setActiveDebatesStore,
  validateDebateArgumentInput,
  validateNewDebateInput,
  type HostedDebate,
} from '@/lib/civic/debateArena';

const MAX_HOSTED_DEBATES = 60;
const MAX_ARGS_PER_DEBATE = 50;

function serializeDebate(debate: HostedDebate) {
  return {
    ...debate,
    opinionShift: computeOpinionShift(debate.preTally, debate.postTally),
  };
}

function handleHostDebate(payload: Record<string, unknown>) {
  const validated = validateNewDebateInput(payload);
  if (!validated.ok) {
    return NextResponse.json({ error: validated.error }, { status: 400 });
  }
  const v = validated.value;
  const activeDebates = getActiveDebatesStore();
  const now = new Date().toISOString();
  const slugBase = v.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 42);
  const id = `${slugBase || 'debate'}-${activeDebates.length + 1}`;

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

function handleAddArgument(payload: Record<string, unknown>) {
  const validated = validateDebateArgumentInput(payload);
  if (!validated.ok) {
    return NextResponse.json({ error: validated.error }, { status: 400 });
  }
  const v = validated.value;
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
    id: `${target.id}-arg-${target.arguments.length + 1}`,
    side: v.side,
    roundLabel: roundPrefix,
    speaker: v.speaker,
    role: 'Cited Contribution',
    claim: v.claim,
    sourceUrl: v.sourceUrl,
    citation: v.citation,
    createdAt: new Date().toISOString(),
  };

  target.arguments = [...target.arguments, argument];
  return NextResponse.json(
    { debate: serializeDebate(target), argument, voteMode: 'off-chain-sentiment' },
    { status: 201 },
  );
}

function handleRecordStance(payload: Record<string, unknown>) {
  const debateId = typeof payload.debateId === 'string' ? payload.debateId.trim() : '';
  const phase = payload.phase;
  const choice = payload.choice;

  if (phase !== 'pre' && phase !== 'post') {
    return NextResponse.json({ error: 'phase must be pre or post' }, { status: 400 });
  }
  if (choice !== 'for' && choice !== 'against' && choice !== 'unsure') {
    return NextResponse.json({ error: 'choice must be for, against, or unsure' }, { status: 400 });
  }

  const activeDebates = getActiveDebatesStore();
  const target = activeDebates.find((d) => d.id === debateId);
  if (!target) {
    return NextResponse.json({ error: 'Hosted debate not found' }, { status: 404 });
  }

  if (phase === 'pre') {
    target.preTally = { ...target.preTally, [choice]: target.preTally[choice] + 1 };
  } else {
    target.postTally = { ...target.postTally, [choice]: target.postTally[choice] + 1 };
  }

  return NextResponse.json({
    debate: serializeDebate(target),
    voteMode: 'off-chain-sentiment',
  });
}

export async function GET() {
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

  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'Payload must be a JSON object' }, { status: 400 });
  }

  const payload = body as Record<string, unknown>;
  const guardRule = payload.action === 'stance' ? 'vote' : 'propose';
  const blocked = await guardRequest(req, guardRule);
  if (blocked) return blocked;

  if (payload.action === 'host') return handleHostDebate(payload);
  if (payload.action === 'argument') return handleAddArgument(payload);
  if (payload.action === 'stance') return handleRecordStance(payload);

  return NextResponse.json(
    { error: 'action must be host, argument, or stance' },
    { status: 400 },
  );
}
