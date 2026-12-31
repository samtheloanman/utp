import { NextRequest, NextResponse } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { guardRequest } from '@/lib/edgeGuard';
import {
  ANONYMOUS_OPINION_LABEL,
  checkAnonymousRateLimit,
  computeAnonymousVoterHash,
  extractClientIp,
  generateBallotSalt,
  parseAnonymousBallotKey,
  parseAnonymousVoteInput,
} from '@/lib/votes/anonymousOpinion';
import {
  checkAnonymousChoice,
  createPublicReadClient,
  createServiceRoleClient,
  fetchAnonymousTallies,
  getAnonymousVotePepper,
  handleCloseAnonymousBallot,
} from '@/lib/votes/anonymousOpinionServer';

export const runtime = 'nodejs';

const MAX_BATCH_KEYS = 50;

interface SaltRow {
  ballot_key: string;
  salt_hex: string | null;
  destroyed_at: string | null;
}

async function resolveOpenBallotSalt(
  db: SupabaseClient,
  ballotKey: string,
): Promise<{ status: 'open'; saltHex: string } | { status: 'closed' } | { status: 'error'; code?: string }> {
  const { data: existing, error: readErr } = await db
    .from('anonymous_opinion_salts')
    .select('ballot_key, salt_hex, destroyed_at')
    .eq('ballot_key', ballotKey)
    .maybeSingle<SaltRow>();

  if (readErr) return { status: 'error', code: (readErr as { code?: string }).code };
  if (existing) {
    if (existing.destroyed_at !== null || !existing.salt_hex) return { status: 'closed' };
    return { status: 'open', saltHex: existing.salt_hex };
  }

  const freshSalt = generateBallotSalt();
  const { error: upsertErr } = await db
    .from('anonymous_opinion_salts')
    .upsert({ ballot_key: ballotKey, salt_hex: freshSalt, destroyed_at: null }, { onConflict: 'ballot_key', ignoreDuplicates: true });

  if (upsertErr) return { status: 'error', code: (upsertErr as { code?: string }).code };

  const { data: persisted, error: rereadErr } = await db
    .from('anonymous_opinion_salts')
    .select('ballot_key, salt_hex, destroyed_at')
    .eq('ballot_key', ballotKey)
    .maybeSingle<SaltRow>();

  if (rereadErr || !persisted) return { status: 'error', code: (rereadErr as { code?: string } | null)?.code };
  if (persisted.destroyed_at !== null || !persisted.salt_hex) return { status: 'closed' };
  return { status: 'open', saltHex: persisted.salt_hex };
}

/**
 * GET /api/ballot/anonymous-vote?ballotKey=... or ?ballotKeys=a,b
 * Returns separate non-binding anonymous opinion tallies (never mixed with signed-in counts).
 */
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const singleRaw = searchParams.get('ballotKey');
  const batchRaw = searchParams.get('ballotKeys');

  if (!singleRaw && !batchRaw) {
    return NextResponse.json({ error: 'ballotKey or ballotKeys query param is required' }, { status: 400 });
  }

  const db = createPublicReadClient();
  if (!db) {
    return NextResponse.json({ error: 'Anonymous voting service is not configured' }, { status: 503 });
  }

  if (singleRaw !== null) {
    const ballotKey = parseAnonymousBallotKey(singleRaw);
    if (!ballotKey) return NextResponse.json({ error: 'Invalid ballotKey' }, { status: 400 });
    const result = await fetchAnonymousTallies(db, [ballotKey]);
    if (!result.ok) {
      console.error('anonymous_opinion_tallies fetch failed', { ballotKey, code: result.code });
      return NextResponse.json({ error: 'Failed to load anonymous tallies' }, { status: 500 });
    }
    return NextResponse.json(result.tallies[ballotKey]);
  }

  const rawList = (batchRaw ?? '')
    .split(',')
    .map((k) => k.trim())
    .filter(Boolean);
  if (rawList.length === 0 || rawList.length > MAX_BATCH_KEYS) {
    return NextResponse.json({ error: `ballotKeys must contain 1 to ${MAX_BATCH_KEYS} keys` }, { status: 400 });
  }

  const keys: string[] = [];
  for (const item of rawList) {
    const parsed = parseAnonymousBallotKey(item);
    if (!parsed) return NextResponse.json({ error: 'Invalid key in ballotKeys' }, { status: 400 });
    if (!keys.includes(parsed)) keys.push(parsed);
  }

  const result = await fetchAnonymousTallies(db, keys);
  if (!result.ok) {
    console.error('anonymous_opinion_tallies batch fetch failed', { code: result.code });
    return NextResponse.json({ error: 'Failed to load anonymous tallies' }, { status: 500 });
  }
  return NextResponse.json({ tallies: result.tallies, label: ANONYMOUS_OPINION_LABEL });
}

/**
 * POST /api/ballot/anonymous-vote
 * Records one anonymous opinion vote per network per ballot using a keyed
 * HMAC-SHA256 hash with a per-ballot salt. Never stores raw IP addresses.
 */
export async function POST(req: NextRequest) {
  const blocked = await guardRequest(req, 'vote');
  if (blocked) return blocked;

  const pepper = getAnonymousVotePepper();
  if (!pepper) {
    return NextResponse.json({ error: 'Anonymous voting is temporarily unavailable' }, { status: 503 });
  }

  const normalizedIp = extractClientIp(req.headers);
  if (!normalizedIp) {
    return NextResponse.json({ error: 'Unable to determine client network address' }, { status: 400 });
  }

  const limit = checkAnonymousRateLimit(normalizedIp, pepper);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: 'Too many requests' },
      { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) } },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }

  const input = parseAnonymousVoteInput(body);
  if (!input.ok) {
    return NextResponse.json({ error: input.message }, { status: 400 });
  }

  const db = createServiceRoleClient();
  if (!db) {
    return NextResponse.json({ error: 'Anonymous voting is temporarily unavailable' }, { status: 503 });
  }

  const checked = await checkAnonymousChoice(db, input.ballotKey, input.choice);
  if ('denied' in checked) return checked.denied;
  const { choice } = checked;

  const saltResult = await resolveOpenBallotSalt(db, input.ballotKey);
  if (saltResult.status === 'closed') {
    return NextResponse.json({ error: 'Ballot is closed to anonymous opinion votes' }, { status: 410 });
  }
  if (saltResult.status === 'error') {
    console.error('anonymous ballot salt lookup failed', { ballotKey: input.ballotKey, code: saltResult.code });
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }

  const voterHash = computeAnonymousVoterHash({
    normalizedIp,
    perBallotSalt: saltResult.saltHex,
    serverPepper: pepper,
  });

  const { error: insertErr } = await db.from('anonymous_opinion_votes').insert({
    ballot_key: input.ballotKey,
    voter_hash: voterHash,
    choice,
  });

  if (insertErr) {
    const code = (insertErr as { code?: string }).code;
    if (code === '23505') {
      return NextResponse.json(
        { error: 'Already voted on this opinion ballot from this network' },
        { status: 409 },
      );
    }
    if (code === 'P0001') {
      return NextResponse.json({ error: 'Ballot is closed to anonymous opinion votes' }, { status: 410 });
    }
    console.error('anonymous_opinion_votes insert failed', { ballotKey: input.ballotKey, code });
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }

  const tallyResult = await fetchAnonymousTallies(db, [input.ballotKey]);
  if (!tallyResult.ok) {
    return NextResponse.json(
      {
        ballotKey: input.ballotKey,
        choice,
        counts: { [choice]: 1 },
        total: 1,
        label: ANONYMOUS_OPINION_LABEL,
      },
      { status: 201 },
    );
  }

  const tally = tallyResult.tallies[input.ballotKey];
  return NextResponse.json(
    {
      ballotKey: tally.ballotKey,
      choice,
      counts: tally.counts,
      total: tally.total,
      label: tally.label,
    },
    { status: 201 },
  );
}

/** DELETE /api/ballot/anonymous-vote — close ballot & destroy per-ballot salt (moderator or CRON_SECRET). */
export async function DELETE(req: NextRequest) {
  return handleCloseAnonymousBallot(req);
}
