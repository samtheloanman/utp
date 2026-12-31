import { timingSafeEqual } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { requireUser } from '@/lib/supabaseAuth/requireUser';
import { createUserScopedClient } from '@/lib/supabaseAuth/userClient';
import { ISSUES } from '@/lib/data';
import { UUID_RE } from '@/lib/api/social';
import { ANONYMOUS_OPINION_LABEL, parseAnonymousBallotKey } from '@/lib/votes/anonymousOpinion';

export interface AnonymousTally {
  ballotKey: string;
  counts: Record<string, number>;
  total: number;
  label: string;
}

interface TallyRow {
  ballot_key: string;
  choice: string;
  vote_count: number | string;
}

interface SaltRow {
  ballot_key: string;
  salt_hex: string | null;
  destroyed_at: string | null;
}

export function createServiceRoleClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function createPublicReadClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function getAnonymousVotePepper(): string | null {
  const pepper = process.env.ANONYMOUS_VOTE_PEPPER?.trim() ?? '';
  return pepper.length >= 16 ? pepper : null;
}

export function buildTalliesMap(keys: string[], rows: TallyRow[]): Record<string, AnonymousTally> {
  const map: Record<string, AnonymousTally> = {};
  for (const key of keys) {
    map[key] = { ballotKey: key, counts: {}, total: 0, label: ANONYMOUS_OPINION_LABEL };
  }
  for (const row of rows) {
    const count = Number(row.vote_count);
    if (!Number.isFinite(count) || count < 0) continue;
    const entry = map[row.ballot_key] ?? {
      ballotKey: row.ballot_key,
      counts: {},
      total: 0,
      label: ANONYMOUS_OPINION_LABEL,
    };
    entry.counts[row.choice] = count;
    entry.total += count;
    map[row.ballot_key] = entry;
  }
  return map;
}

export async function fetchAnonymousTallies(
  db: SupabaseClient,
  keys: string[],
): Promise<{ ok: true; tallies: Record<string, AnonymousTally> } | { ok: false; code?: string }> {
  const { data, error } = await db.rpc('anonymous_opinion_tallies', { p_ballot_keys: keys });
  if (error) {
    return { ok: false, code: (error as { code?: string }).code };
  }
  const rows = Array.isArray(data) ? (data as TallyRow[]) : [];
  return { ok: true, tallies: buildTalliesMap(keys, rows) };
}

const SAMPLE_ISSUE_CHOICES = ['for', 'against', 'unsure'];

interface BallotRow {
  status: string;
  opens_at: string;
  closes_at: string | null;
  civic_proposal_options: Array<{ option_key: string }>;
}

/**
 * Checks that the ballot exists, is open now and offers the choice.
 * Returns the choice as the ballot spells it, or the response to send.
 */
export async function checkAnonymousChoice(
  db: SupabaseClient,
  ballotKey: string,
  choice: string,
): Promise<{ choice: string } | { denied: NextResponse }> {
  const deny = (error: string, status: number) => ({ denied: NextResponse.json({ error }, { status }) });
  let options = SAMPLE_ISSUE_CHOICES;
  if (!ISSUES.some((issue) => issue.id === ballotKey)) {
    if (!UUID_RE.test(ballotKey)) return deny('Ballot not found', 404);
    const { data, error } = await db
      .from('civic_proposals')
      .select('status, opens_at, closes_at, civic_proposal_options(option_key)')
      .eq('id', ballotKey)
      .maybeSingle<BallotRow>();
    if (error) {
      console.error('anonymous ballot lookup failed', { ballotKey, code: error.code });
      return deny('Internal Server Error', 500);
    }
    if (!data) return deny('Ballot not found', 404);
    const now = Date.now();
    const ended = data.closes_at !== null && Date.parse(data.closes_at) <= now;
    if (data.status !== 'active' || ended || Date.parse(data.opens_at) > now) {
      return deny('Ballot is closed to anonymous opinion votes', 410);
    }
    options = data.civic_proposal_options.map((o) => o.option_key);
  }
  const match = options.find((key) => key.toLowerCase() === choice);
  return match ? { choice: match } : deny('That choice is not on this ballot', 400);
}

function hasValidCronSecret(req: NextRequest): boolean {
  const secret = process.env.CRON_SECRET?.trim() ?? '';
  if (!secret) return false;
  const authHeader = req.headers.get('authorization') ?? '';
  const expected = `Bearer ${secret}`;
  const a = Buffer.from(authHeader, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}

async function authorizeCloseRequest(req: NextRequest): Promise<Response | null> {
  if (hasValidCronSecret(req)) return null;

  const auth = await requireUser(req);
  if ('error' in auth) return auth.error;

  const { data: isMod, error } = await createUserScopedClient(auth.accessToken).rpc('is_moderator');
  if (error || isMod !== true) {
    return NextResponse.json({ error: 'Moderator or cron authorization required' }, { status: 403 });
  }
  return null;
}

/** Shared handler for DELETE /api/ballot/anonymous-vote and POST /api/ballot/anonymous-vote/close. */
export async function handleCloseAnonymousBallot(req: NextRequest): Promise<Response> {
  const denied = await authorizeCloseRequest(req);
  if (denied) return denied;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }
  const record = body && typeof body === 'object' && !Array.isArray(body) ? (body as Record<string, unknown>) : {};
  const ballotKey = parseAnonymousBallotKey(record.ballotKey);
  if (!ballotKey) {
    return NextResponse.json({ error: 'ballotKey is required' }, { status: 400 });
  }

  const db = createServiceRoleClient();
  if (!db) {
    return NextResponse.json({ error: 'Anonymous voting service is not configured' }, { status: 503 });
  }

  const { error: destroyErr } = await db.rpc('destroy_anonymous_ballot_salt', { p_ballot_key: ballotKey });
  if (destroyErr) {
    console.error('destroy_anonymous_ballot_salt failed', {
      ballotKey,
      code: (destroyErr as { code?: string }).code,
    });
    return NextResponse.json({ error: 'Failed to close anonymous ballot' }, { status: 500 });
  }

  const { data: saltRow, error: verifyErr } = await db
    .from('anonymous_opinion_salts')
    .select('ballot_key, salt_hex, destroyed_at')
    .eq('ballot_key', ballotKey)
    .maybeSingle<SaltRow>();

  if (verifyErr || !saltRow || saltRow.salt_hex !== null || !saltRow.destroyed_at) {
    console.error('anonymous ballot salt destruction verification failed', { ballotKey });
    return NextResponse.json({ error: 'Salt destruction verification failed' }, { status: 500 });
  }

  return NextResponse.json({
    ballotKey,
    closed: true,
    saltDestroyed: true,
    destroyedAt: saltRow.destroyed_at,
  });
}
