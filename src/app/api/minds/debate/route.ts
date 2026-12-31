import { NextRequest, NextResponse } from 'next/server';
import { simulateCitedDebate } from '@/lib/minds/debateEngine';

interface DebateRequestBody {
  topicId?: unknown;
  customQuestion?: unknown;
  mindSlugs?: unknown;
}

export async function POST(req: NextRequest) {
  let parsed: unknown;
  try {
    parsed = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body' }, { status: 400 });
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return NextResponse.json({ error: 'Request body must be a JSON object' }, { status: 400 });
  }
  const body: DebateRequestBody = parsed;

  if (!Array.isArray(body.mindSlugs) || body.mindSlugs.length < 2 || body.mindSlugs.length > 4) {
    return NextResponse.json(
      { error: 'Select between 2 and 4 minds for a cited debate simulation.' },
      { status: 400 },
    );
  }

  const mindSlugs = body.mindSlugs.filter((s): s is string => typeof s === 'string' && s.trim().length > 0);
  if (mindSlugs.length < 2) {
    return NextResponse.json({ error: 'At least 2 valid mind slugs are required.' }, { status: 400 });
  }

  const topicId = typeof body.topicId === 'string' ? body.topicId.slice(0, 80) : undefined;
  const customQuestion =
    typeof body.customQuestion === 'string' ? body.customQuestion.slice(0, 360) : undefined;

  const debate = simulateCitedDebate({
    topicId,
    customQuestion,
    mindSlugs,
  });

  return NextResponse.json({ debate }, { status: 200 });
}
