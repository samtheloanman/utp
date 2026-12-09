import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { requireUser } from '@/lib/supabaseAuth/requireUser';
import { createUserScopedClient } from '@/lib/supabaseAuth/userClient';
import { UUID_RE, readJsonBody, rpcErrorResponse } from '@/lib/api/social';
import { FEEDBACK_CATEGORY_IDS, FEEDBACK_STATUSES as STATUSES } from '@/lib/feedback';

function anonClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) throw new Error('Supabase is not configured');
  return createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
}

/**
 * POST /api/feedback { category, message, pageUrl?, website? }
 * Open to everyone. Signed-in callers are recorded by the database from their
 * session, never from the payload. `website` is a honeypot: bots fill it.
 */
export async function POST(req: NextRequest) {
  const body = await readJsonBody(req);
  if (!body) return NextResponse.json({ message: 'Invalid feedback' }, { status: 400 });
  if (typeof body.website === 'string' && body.website !== '') return NextResponse.json({ ok: true });

  const category = body.category;
  const message = typeof body.message === 'string' ? body.message.trim() : '';
  const pageUrl = typeof body.pageUrl === 'string' ? body.pageUrl.slice(0, 500) : null;
  if (typeof category !== 'string' || !FEEDBACK_CATEGORY_IDS.includes(category)) {
    return NextResponse.json({ message: 'Pick a feedback type' }, { status: 400 });
  }
  if (message.length < 3 || message.length > 2000) {
    return NextResponse.json({ message: 'Message must be 3 to 2000 characters' }, { status: 400 });
  }

  const auth = await requireUser(req);
  const client = 'error' in auth ? anonClient() : createUserScopedClient(auth.accessToken);
  const { error } = await client.rpc('submit_feedback', {
    p_category: category,
    p_message: message,
    p_page_url: pageUrl,
    p_user_agent: req.headers.get('user-agent')?.slice(0, 300) ?? null,
  });
  if (error) return rpcErrorResponse(error, 'submit_feedback');
  return NextResponse.json({ ok: true });
}

/** GET /api/feedback?status= — moderator inbox. The database refuses everyone else. */
export async function GET(req: NextRequest) {
  const auth = await requireUser(req);
  if ('error' in auth) return auth.error;
  const status = req.nextUrl.searchParams.get('status');
  const { data, error } = await createUserScopedClient(auth.accessToken).rpc('list_feedback', {
    p_status: status && (STATUSES as readonly string[]).includes(status) ? status : null,
  });
  if (error) return rpcErrorResponse(error, 'list_feedback');
  return NextResponse.json({ items: data ?? [] });
}

/** PATCH /api/feedback { id, status } — moderator marks an item. */
export async function PATCH(req: NextRequest) {
  const auth = await requireUser(req);
  if ('error' in auth) return auth.error;
  const body = await readJsonBody(req);
  const id = typeof body?.id === 'string' ? body.id.trim() : '';
  const status = body?.status;
  if (!UUID_RE.test(id) || typeof status !== 'string' || !(STATUSES as readonly string[]).includes(status)) {
    return NextResponse.json({ message: 'id and a valid status are required' }, { status: 400 });
  }
  const { data, error } = await createUserScopedClient(auth.accessToken).rpc('set_feedback_status', {
    p_id: id,
    p_status: status,
  });
  if (error) return rpcErrorResponse(error, 'set_feedback_status');
  return NextResponse.json(data);
}
