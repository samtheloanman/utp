import { NextRequest, NextResponse } from 'next/server';
import { buildMindAvatarSvg, getMindBySlug } from '@/lib/minds/catalog';

export async function GET(req: NextRequest) {
  const slug = req.nextUrl.searchParams.get('slug')?.trim() ?? '';
  const mind = getMindBySlug(slug);
  if (!mind) return NextResponse.json({ error: 'Unknown mind' }, { status: 404 });
  const svg = buildMindAvatarSvg(mind);

  return new NextResponse(svg, {
    status: 200,
    headers: {
      'Content-Type': 'image/svg+xml; charset=utf-8',
      // Opened directly, an SVG is a document; this stops it from running or loading anything.
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'Cache-Control': 'public, max-age=86400, immutable',
    },
  });
}
