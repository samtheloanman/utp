import { createClient } from '@supabase/supabase-js';
import { readJsonBody } from '@/lib/api/social';
import { guardRequest } from '@/lib/edgeGuard';
import { requireUser } from '@/lib/supabaseAuth/requireUser';
import { createUserScopedClient } from '@/lib/supabaseAuth/userClient';
import { clubTrack, tracks } from '@/lib/volunteer';

const unavailable = () => new Response(null, { status: 503 });

export async function POST(req: Request) {
  const blocked = await guardRequest(req, 'volunteer');
  if (blocked) return blocked;
  const body = await readJsonBody(req);
  const email = typeof body?.email === 'string' ? body.email.trim() : '';
  const track = body?.track;
  const school = track === clubTrack && typeof body?.school === 'string' ? body.school.trim() : null;
  if (typeof track !== 'string' || !tracks.includes(track) || email.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || body?.website ||
      (track === clubTrack && (!school || school.length > 120))) {
    return new Response(null, { status: 400 });
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return unavailable();
  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { error } = await client.from('volunteer_signups').insert({ email, track, school });
  // A repeat signup gets the same answer, so the form does not reveal who has signed up.
  if (error && error.code !== '23505') {
    console.error('volunteer signup failed', { code: error.code });
    return unavailable();
  }
  return new Response(null, { status: 201 });
}

export async function GET(req: Request) {
  const auth = await requireUser(req);
  if ('error' in auth) return auth.error;
  const client = createUserScopedClient(auth.accessToken);
  const moderator = await client.rpc('is_moderator');
  if (moderator.error) return unavailable();
  if (moderator.data !== true) return new Response(null, { status: 403 });
  const page = Number(new URL(req.url).searchParams.get('page') ?? 0);
  if (!Number.isInteger(page) || page < 0 || page > 1000000) return new Response(null, { status: 400 });
  const { data, error } = await client.from('volunteer_signups')
    .select('id,email,track,school,created_at').order('created_at', { ascending: false })
    .range(page * 25, page * 25 + 25);
  if (error || !data) return unavailable();
  return Response.json({ items: data.slice(0, 25), more: data.length > 25 }, {
    headers: { 'Cache-Control': 'private, no-store' },
  });
}
