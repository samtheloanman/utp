import { NextRequest, NextResponse } from 'next/server';
import { guardRequest } from '@/lib/edgeGuard';
import {
  SPECTRUM_BANDS,
  computeSpectrumPollSummary,
  getActiveSpectrumPollsStore,
  recordSpectrumVote,
  setActiveSpectrumPollsStore,
  validateSpectrumVoteInput,
} from '@/lib/civic/spectrumPolling';

export async function GET() {
  return NextResponse.json({
    voteMode: 'off-chain-sentiment-spectrum-calibrated',
    bands: SPECTRUM_BANDS,
    polls: getActiveSpectrumPollsStore().map(computeSpectrumPollSummary),
  });
}

export async function POST(req: NextRequest) {
  const blocked = await guardRequest(req, 'vote');
  if (blocked) return blocked;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const currentStore = getActiveSpectrumPollsStore();
  const validated = validateSpectrumVoteInput(body, currentStore);
  if (!validated.ok) {
    return NextResponse.json({ error: validated.error }, { status: 400 });
  }

  const nextStore = recordSpectrumVote(currentStore, validated.value);
  setActiveSpectrumPollsStore(nextStore);
  const updated = nextStore.find((p) => p.id === validated.value.pollId)!;

  return NextResponse.json({
    voteMode: 'off-chain-sentiment-spectrum-calibrated',
    poll: computeSpectrumPollSummary(updated),
  });
}
