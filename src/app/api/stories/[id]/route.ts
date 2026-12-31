import { NextRequest, NextResponse } from 'next/server';
import { UUID_RE } from '@/lib/api/social';
import { getStory } from '@/lib/stories/store';

/** GET /api/stories/:id — one story with its coverage, for a discussion page. */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID_RE.test(id)) return NextResponse.json({ message: 'Story id is not valid' }, { status: 400 });
  try {
    const story = await getStory(id);
    if (!story) return NextResponse.json({ message: 'Story not found' }, { status: 404 });
    return NextResponse.json(
      { story },
      { headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' } },
    );
  } catch (error) {
    console.error('get story failed', { error: String(error) });
    return NextResponse.json({ message: 'Stories are unavailable right now' }, { status: 503 });
  }
}
