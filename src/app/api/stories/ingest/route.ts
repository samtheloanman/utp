import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { fetchIndependentNews } from '@/lib/news/rss';
import { toStoryRows } from '@/lib/stories/ingest';

export const runtime = 'nodejs';
export const maxDuration = 60;

/**
 * GET /api/stories/ingest — reads every feed once and stores new or changed stories.
 * Called by Vercel Cron with `Authorization: Bearer $CRON_SECRET`.
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!secret || !serviceKey || !url) {
    return NextResponse.json({ message: 'Story ingest is not configured' }, { status: 503 });
  }
  if (req.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
  }

  const { items, activeSourceCount, failedSourceCount } = await fetchIndependentNews();
  const rows = toStoryRows(items);
  const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await db.rpc('ingest_stories', { p_rows: rows });
  if (error) {
    console.error('ingest_stories failed', { code: error.code, message: error.message });
    return NextResponse.json({ message: 'Stories were not stored' }, { status: 500 });
  }
  return NextResponse.json({ fetched: rows.length, written: data, activeSourceCount, failedSourceCount });
}
