import { NextRequest, NextResponse } from 'next/server';
import { decodeCursor, parseLimit } from '@/lib/stories/cursor';
import { listStories } from '@/lib/stories/store';

const TOPIC_RE = /^[a-z0-9-]{1,80}$/;

/** GET /api/stories?topic=&cursor=&limit= — stored stories, newest first, with real coverage counts. */
export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const topic = params.get('topic');
  const rawCursor = params.get('cursor');
  const cursor = rawCursor ? decodeCursor(rawCursor) : null;
  const limit = parseLimit(params.get('limit'), 20, 50);
  if ((topic !== null && !TOPIC_RE.test(topic)) || (rawCursor && !cursor) || limit === null) {
    return NextResponse.json({ message: 'topic, cursor or limit is not valid' }, { status: 400 });
  }
  try {
    return NextResponse.json(await listStories({ topic, cursor, limit }), {
      headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' },
    });
  } catch (error) {
    console.error('list stories failed', { error: String(error) });
    return NextResponse.json({ message: 'Stories are unavailable right now' }, { status: 503 });
  }
}
