import { NextResponse } from 'next/server';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { fetchIndependentNews } from '@/lib/news/rss';
import { getIndependentSources } from '@/lib/news/sources';
import { assignEvents, LOOKBACK_HOURS } from '@/lib/stories/events';
import { toStoryRows } from '@/lib/stories/ingest';

export const runtime = 'nodejs';
export const maxDuration = 60;

/** Deep enough that busy outlets do not lose stories between runs. */
const ITEMS_PER_FEED = 40;
/** The most ingest_stories accepts in one call. */
const BATCH_SIZE = 1000;

interface RecentStory {
  id: string;
  title: string;
  raw_excerpt: string;
  published_at: string;
  event_id: string | null;
}

async function callRpc<T>(db: SupabaseClient, name: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await db.rpc(name, args);
  if (error) throw new Error(`${name}: ${error.code} ${error.message}`);
  return data as T;
}

async function regroupEvents(db: SupabaseClient): Promise<number> {
  const recent = await callRpc<RecentStory[]>(db, 'recent_stories', { p_hours: LOOKBACK_HOURS });
  const stories = recent.map((s) => ({
    id: s.id,
    title: s.title,
    excerpt: s.raw_excerpt,
    publishedAt: s.published_at,
    eventId: s.event_id,
  }));
  return callRpc<number>(db, 'set_story_events', { p_rows: assignEvents(stories, Date.now()) });
}

/**
 * GET /api/stories/ingest — reads every feed once and stores new or changed stories,
 * then groups recent ones that cover the same event.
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

  const sources = getIndependentSources({ includePublicBroadcasters: true });
  const { items, activeSourceCount, failedSourceCount } = await fetchIndependentNews(sources, ITEMS_PER_FEED);
  const rows = toStoryRows(items);
  const db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  try {
    let written = 0;
    for (let i = 0; i < rows.length; i += BATCH_SIZE) {
      written += await callRpc<number>(db, 'ingest_stories', { p_rows: rows.slice(i, i + BATCH_SIZE) });
    }
    const regrouped = await regroupEvents(db);
    return NextResponse.json({ fetched: rows.length, written, regrouped, activeSourceCount, failedSourceCount });
  } catch (error) {
    console.error('story ingest failed', { error: String(error) });
    return NextResponse.json({ message: 'Stories were not stored' }, { status: 500 });
  }
}
