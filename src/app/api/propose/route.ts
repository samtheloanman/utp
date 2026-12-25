import { NextRequest, NextResponse } from 'next/server';
import { isPlaceholderSupabaseClient } from '@/lib/civic/voterSession';
import { supabase } from '@/lib/supabase';
import { requireUser } from '@/lib/supabaseAuth/requireUser';
import { createUserScopedClient } from '@/lib/supabaseAuth/userClient';
import { guardRequest } from '@/lib/edgeGuard';

// The table requires a title of at least 5 characters once trimmed.
const MIN_TITLE = 5;
const MAX_TITLE = 200;
const MAX_DESCRIPTION = 2000;
const MAX_URL = 2048;
const MAX_SHORT = 50;
// Explicit list: proposer_id (an auth user UUID) is never exposed to anonymous callers.
const PUBLIC_COLUMNS = 'id,title,description,source_url,bias_score,category,status,created_at,bill_id,upvote_count';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;

function optionalString(v: unknown, max: number): string | null | undefined {
  if (v === undefined || v === null || v === '') return null;
  if (typeof v !== 'string' || v.length > max) return undefined;
  return v.trim();
}

function isHttpUrl(v: string): boolean {
  try {
    const u = new URL(v);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * POST /api/propose
 * Creates a voting proposal. Requires a signed-in user; the proposer is always
 * the session user and vote counts are never accepted from the client.
 */
export async function POST(req: NextRequest) {
  const blocked = await guardRequest(req, 'propose');
  if (blocked) return blocked;
  const auth = await requireUser(req);
  if ('error' in auth) return auth.error;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid request body' }, { status: 400 });
  }
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;

  const title = typeof b.title === 'string' ? b.title.trim() : '';
  if (title.length < MIN_TITLE || title.length > MAX_TITLE) {
    return NextResponse.json({ error: `Title is required (${MIN_TITLE}-${MAX_TITLE} characters)` }, { status: 400 });
  }

  const sourceUrl = optionalString(b.sourceUrl, MAX_URL);
  if (sourceUrl === undefined || (sourceUrl !== null && !isHttpUrl(sourceUrl))) {
    return NextResponse.json({ error: 'sourceUrl must be an http(s) URL' }, { status: 400 });
  }
  const billId = optionalString(b.billId, 36);
  if (billId === undefined || (billId !== null && !UUID_RE.test(billId))) {
    return NextResponse.json({ error: 'billId must be a bill id' }, { status: 400 });
  }
  const description = optionalString(b.description, MAX_DESCRIPTION);
  const bias = optionalString(b.bias, MAX_SHORT);
  const category = optionalString(b.category, MAX_SHORT);
  if (description === undefined || bias === undefined || category === undefined) {
    return NextResponse.json({ error: 'Invalid field length or type' }, { status: 400 });
  }

  try {
    const client = createUserScopedClient(auth.accessToken);
    const { data, error } = await client
      .from('civic_proposals')
      .insert({
        title,
        description: description ?? '',
        source_url: sourceUrl,
        bias_score: bias ?? 'center',
        category: category ?? 'General',
        proposer_id: auth.user.id,
        bill_id: billId,
      })
      .select(PUBLIC_COLUMNS)
      .single();

    if (error) {
      if ((error as { code?: string }).code === '23505') {
        return NextResponse.json({ error: 'This article has already been proposed' }, { status: 409 });
      }
      if ((error as { code?: string }).code === '54000') {
        return NextResponse.json({ error: 'You can submit three issues a day. Try again tomorrow.' }, { status: 429 });
      }
      if ((error as { code?: string }).code === '23503') {
        return NextResponse.json({ error: 'That bill is not stored here' }, { status: 400 });
      }
      console.error('propose insert failed', { code: (error as { code?: string }).code });
      return NextResponse.json({ error: 'Failed to create proposal' }, { status: 500 });
    }
    return NextResponse.json({ success: true, proposal: data }, { status: 201 });
  } catch {
    console.error('propose handler failed');
    return NextResponse.json({ error: 'Failed to create proposal' }, { status: 500 });
  }
}

/**
 * GET /api/propose
 * Lists voting proposals (public read). limit defaults to 20, max 50.
 */
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const status = searchParams.get('status') || 'active';
  const parsed = parseInt(searchParams.get('limit') || '', 10);
  const limit = Number.isFinite(parsed) && parsed > 0 ? Math.min(parsed, MAX_LIMIT) : DEFAULT_LIMIT;

  const id = searchParams.get('id');
  if (id !== null && !UUID_RE.test(id)) {
    return NextResponse.json({ proposals: [], error: 'id must be a valid UUID' }, { status: 400 });
  }
  if (isPlaceholderSupabaseClient(supabase)) {
    return NextResponse.json({ proposals: [], total: 0, timestamp: new Date().toISOString() });
  }
  const base = supabase.from('civic_proposals').select(PUBLIC_COLUMNS).eq('kind', 'community_proposal');
  // Row-level security already hides other people's pending issues.
  const scoped = id ? base.eq('id', id) : base.eq('status', status);
  const sorted = searchParams.get('sort') === 'top'
    ? scoped.order('upvote_count', { ascending: false }).order('created_at', { ascending: false })
    : scoped.order('created_at', { ascending: false });
  const { data, error } = await sorted.limit(limit);

  if (error) {
    console.error('propose fetch failed', { code: (error as { code?: string }).code });
    return NextResponse.json({ proposals: [], error: 'Failed to fetch proposals' }, { status: 500 });
  }

  return NextResponse.json({
    proposals: data || [],
    total: data?.length || 0,
    timestamp: new Date().toISOString(),
  });
}
