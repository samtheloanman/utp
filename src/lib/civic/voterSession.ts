import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/supabaseAuth/requireUser';
import { createUserScopedClient } from '@/lib/supabaseAuth/userClient';

export const CIVIC_VOTER_COOKIE = 'utp_civic_voter';
const VALID_TOKEN_RE = /^[A-Za-z0-9_-]{12,128}$/;

export function hasLiveSupabaseEnv(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return Boolean(
    url &&
      key &&
      !url.includes('placeholder.supabase.co') &&
      !url.includes('your-project.supabase.co') &&
      key !== 'placeholder-key' &&
      key !== 'your-anon-key',
  );
}

export function isPlaceholderSupabaseClient(client: unknown): boolean {
  if (hasLiveSupabaseEnv()) return false;
  const clientUrl = (client as { supabaseUrl?: unknown } | null)?.supabaseUrl;
  return (
    typeof clientUrl === 'string' &&
    (clientUrl.includes('placeholder.supabase.co') || clientUrl.includes('your-project.supabase.co'))
  );
}

export async function createCivicDbClient(req?: NextRequest): Promise<{
  client: SupabaseClient;
  userId: string | null;
}> {
  if (req) {
    const auth = await requireUser(req);
    if (!('error' in auth)) {
      return {
        client: createUserScopedClient(auth.accessToken),
        userId: auth.user.id,
      };
    }
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
  return {
    client: createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    }),
    userId: null,
  };
}

export function resolveCivicVoterToken(req: NextRequest): {
  voterToken: string;
  shouldSetCookie: boolean;
} {
  const existing = req.cookies.get(CIVIC_VOTER_COOKIE)?.value?.trim() ?? '';
  if (VALID_TOKEN_RE.test(existing)) {
    return { voterToken: existing, shouldSetCookie: false };
  }
  return { voterToken: globalThis.crypto.randomUUID(), shouldSetCookie: true };
}

export function attachCivicVoterCookie(
  res: NextResponse,
  voterToken: string,
  shouldSetCookie: boolean,
): NextResponse {
  if (!shouldSetCookie) return res;
  res.cookies.set({
    name: CIVIC_VOTER_COOKIE,
    value: voterToken,
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 365,
    secure: process.env.NODE_ENV === 'production',
  });
  return res;
}
