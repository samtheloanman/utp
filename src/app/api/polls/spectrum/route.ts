import { NextRequest, NextResponse } from 'next/server';
import { guardRequest } from '@/lib/edgeGuard';
import {
  SPECTRUM_BANDS,
  computeSpectrumPollSummary,
  getActiveSpectrumPollsStore,
  recordSpectrumVote,
  setActiveSpectrumPollsStore,
  validateSpectrumVoteInput,
  type SpectrumPoll,
} from '@/lib/civic/spectrumPolling';
import {
  attachCivicVoterCookie,
  createCivicDbClient,
  hasLiveSupabaseEnv,
  resolveCivicVoterToken,
} from '@/lib/civic/voterSession';

export async function GET() {
  if (hasLiveSupabaseEnv()) {
    try {
      const { client } = await createCivicDbClient();
      const { data, error } = await client.rpc('list_spectrum_polls');
      if (!error && Array.isArray(data) && data.length > 0) {
        return NextResponse.json({
          voteMode: 'off-chain-sentiment-spectrum-calibrated',
          bands: SPECTRUM_BANDS,
          polls: (data as SpectrumPoll[]).map(computeSpectrumPollSummary),
        });
      }
    } catch (err) {
      console.warn('spectrum polls rpc fallback to seeded store', String(err));
    }
  }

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

  const { voterToken, shouldSetCookie } = resolveCivicVoterToken(req);

  if (hasLiveSupabaseEnv()) {
    const { client, userId } = await createCivicDbClient(req);
    const { data, error } = await client.rpc('cast_spectrum_poll_vote', {
      p_poll_id: validated.value.pollId,
      p_option_id: validated.value.optionId,
      p_band: validated.value.band,
      p_voter_token: voterToken,
    });
    if (error) {
      const code = (error as { code?: string }).code;
      if (code === 'P0002') {
        return NextResponse.json({ error: 'Unknown spectrum poll or option' }, { status: 404 });
      }
      if (code === '22023') {
        return NextResponse.json({ error: error.message || 'Invalid vote input' }, { status: 400 });
      }
      console.error('cast_spectrum_poll_vote failed', { code, message: error.message });
      return NextResponse.json({ error: 'Spectrum poll service unavailable' }, { status: 500 });
    }
    const res = NextResponse.json({
      voteMode: 'off-chain-sentiment-spectrum-calibrated',
      poll: computeSpectrumPollSummary(data as SpectrumPoll),
    });
    return userId ? res : attachCivicVoterCookie(res, voterToken, shouldSetCookie);
  }

  const nextStore = recordSpectrumVote(currentStore, validated.value, voterToken);
  setActiveSpectrumPollsStore(nextStore);
  const updated = nextStore.find((p) => p.id === validated.value.pollId)!;

  const res = NextResponse.json({
    voteMode: 'off-chain-sentiment-spectrum-calibrated',
    poll: computeSpectrumPollSummary(updated),
  });
  return attachCivicVoterCookie(res, voterToken, shouldSetCookie);
}
