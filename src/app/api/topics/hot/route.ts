import { NextRequest, NextResponse } from 'next/server';
import { REGIONAL_PRIORITY_TOPICS } from '@/data/regionalPriorityTopics';
import { rpcErrorResponse } from '@/lib/api/social';
import { supabase } from '@/lib/supabase';
import type { HotTopicDto } from '@/lib/stories/types';

const HOURS: Record<string, number> = { '24h': 24, '7d': 168 };
const SLUG_BY_ID = new Map(REGIONAL_PRIORITY_TOPICS.map((t) => [t.id, t.slug]));

interface HotRow {
  id: string;
  title: string;
  category: string;
  vote_count: number;
  comment_count: number;
}

/** GET /api/topics/hot?window=24h|7d — up to five topics by votes plus comments. Quiet topics are left out. */
export async function GET(req: NextRequest) {
  const hours = HOURS[req.nextUrl.searchParams.get('window') ?? '24h'];
  if (!hours) return NextResponse.json({ message: 'window must be 24h or 7d' }, { status: 400 });

  const { data, error } = await supabase.rpc('hot_topics', { p_hours: hours, p_limit: 5 });
  if (error) return rpcErrorResponse(error, 'hot_topics');
  const topics: HotTopicDto[] = ((data ?? []) as HotRow[]).map((t) => ({
    id: t.id,
    slug: SLUG_BY_ID.get(t.id) ?? null,
    title: t.title,
    category: t.category,
    voteCount: Number(t.vote_count),
    commentCount: Number(t.comment_count),
  }));
  return NextResponse.json(
    { topics },
    { headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' } },
  );
}
