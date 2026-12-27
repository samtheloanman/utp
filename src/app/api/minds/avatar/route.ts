import { NextRequest, NextResponse } from 'next/server';
import { buildMindAvatarSvg, getAllMinds, getMindBySlug } from '@/lib/minds/catalog';

export async function GET(req: NextRequest) {
  const slug = req.nextUrl.searchParams.get('slug')?.trim() || 'nikola-tesla';
  const mind = getMindBySlug(slug) ?? getAllMinds()[0];
  const svg = buildMindAvatarSvg(mind);

  return new NextResponse(svg, {
    status: 200,
    headers: {
      'Content-Type': 'image/svg+xml; charset=utf-8',
      'Cache-Control': 'public, max-age=86400, immutable',
    },
  });
}
