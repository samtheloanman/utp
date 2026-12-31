import React from 'react';
import { ImageResponse } from 'next/og';
import { NextRequest } from 'next/server';
import { verifySourceMediaRelevance } from '@/lib/news/thumbnails';

export const runtime = 'nodejs';

const WIDTH = 1280;
const HEIGHT = 720;

const ALLOWED_THUMBNAIL_HOSTS = new Set([
  'i.ytimg.com',
  'i1.ytimg.com',
  'i2.ytimg.com',
  'i3.ytimg.com',
  'i4.ytimg.com',
  'img.youtube.com',
  'upload.wikimedia.org',
  'images.unsplash.com',
]);

function allowPublicMediaUrl(url: string | null): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:') return null;
    if (!ALLOWED_THUMBNAIL_HOSTS.has(parsed.hostname.toLowerCase())) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

interface ThumbnailText {
  hookWords: string;
  region: string;
  category: string;
}

/** Draws the card to bytes, so a failed remote image throws here and not halfway through the response. */
async function drawThumbnail({ hookWords, region, category }: ThumbnailText, imageUrl: string | null): Promise<ArrayBuffer> {
  const image = new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'stretch',
          background: 'linear-gradient(135deg, #06323E 0%, #0A5466 58%, #0C617A 100%)',
          color: '#F7FAFB',
          fontFamily: 'sans-serif',
          position: 'relative',
          overflow: 'hidden',
        }}
      >
        {/* Left 56%: Element 1 (Region Badge) + Element 2 (Massive 1-3 Word Hook legible at 168x94px) */}
        <div
          style={{
            width: '58%',
            padding: '54px 44px 54px 60px',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            zIndex: 2,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <div
              style={{
                padding: '10px 22px',
                borderRadius: '999px',
                backgroundColor: '#17A6C8',
                color: '#06323E',
                fontSize: '26px',
                fontWeight: 900,
                letterSpacing: '0.06em',
              }}
            >
              {region}
            </div>
            <div
              style={{
                padding: '10px 20px',
                borderRadius: '999px',
                border: '2px solid #6FD9EC',
                color: '#EAF3F5',
                fontSize: '22px',
                fontWeight: 700,
                letterSpacing: '0.05em',
              }}
            >
              {category}
            </div>
          </div>

          <div
            style={{
              fontSize: '104px',
              fontWeight: 900,
              lineHeight: 0.98,
              letterSpacing: '-0.03em',
              color: '#F7FAFB',
              textTransform: 'uppercase',
              display: 'flex',
              flexWrap: 'wrap',
            }}
          >
            {hookWords}
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              fontSize: '22px',
              fontWeight: 700,
              color: '#CBB996',
              letterSpacing: '0.04em',
            }}
          >
            <span>UNITING THE PEOPLE</span>
          </div>
        </div>

        {/* Right 42%: Element 3 (Focal Recreated Source Frame or High-Contrast Regional Emblem) */}
        <div
          style={{
            width: '42%',
            height: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '42px 52px 42px 12px',
          }}
        >
          <div
            style={{
              width: '100%',
              height: '100%',
              borderRadius: '28px',
              border: '4px solid #6FD9EC',
              backgroundColor: '#082A33',
              overflow: 'hidden',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              position: 'relative',
            }}
          >
            {imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={imageUrl}
                alt=""
                width={460}
                height={620}
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  opacity: 0.9,
                }}
              />
            ) : (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '24px',
                  textAlign: 'center',
                }}
              >
                <div
                  style={{
                    width: '170px',
                    height: '170px',
                    borderRadius: '999px',
                    border: '10px solid #17A6C8',
                    backgroundColor: '#0A5466',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '64px',
                    fontWeight: 900,
                    color: '#F7FAFB',
                    marginBottom: '22px',
                  }}
                >
                  {region.slice(0, 3)}
                </div>
                <div
                  style={{
                    fontSize: '26px',
                    fontWeight: 800,
                    color: '#6FD9EC',
                    letterSpacing: '0.08em',
                  }}
                >
                  {category}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    ),
    {
      width: WIDTH,
      height: HEIGHT,
    },
  );
  return image.arrayBuffer();
}

async function drawWithFallback(text: ThumbnailText, imageUrl: string | null): Promise<ArrayBuffer> {
  try {
    return await drawThumbnail(text, imageUrl);
  } catch (error) {
    if (!imageUrl) throw error;
    console.error('thumbnail source image failed; drawing without it', { error: String(error) });
    return drawThumbnail(text, null);
  }
}

/**
 * GET /api/news/thumbnail
 * Recreates a 1280x720 (16:9) high-CTR podcast/investigative thumbnail obeying:
 *   1. Information-Split Rule: massive 1-3 word visual hook (never repeats full headline)
 *   2. 3-Element Rule: (1) Focal source frame / regional emblem, (2) Bold hook, (3) Region badge
 *   3. 168x94px mobile legibility & dark civic-teal chiaroscuro contrast (DESIGN.md §2 dark photo-badge ramp #0C617A -> #06323E)
 */
export async function GET(req: NextRequest) {
  const sp = new URL(req.url).searchParams;
  const rawHook = (sp.get('hook') ?? 'PRIMARY RECORD').trim().toUpperCase().slice(0, 28);
  const hookWords = rawHook.split(/\s+/).slice(0, 3).join(' ') || 'PRIMARY RECORD';
  const region = (sp.get('region') ?? 'GLOBAL DESK').trim().toUpperCase().slice(0, 26);
  const category = (sp.get('cat') ?? 'EVIDENCE').trim().toUpperCase().slice(0, 22);
  const rawImg = sp.get('img');

  const verified = verifySourceMediaRelevance(rawImg, hookWords);
  const safeRemoteUrl = allowPublicMediaUrl(verified.sanitizedUrl);

  try {
    return new Response(await drawWithFallback({ hookWords, region, category }, safeRemoteUrl), {
      headers: {
        'Content-Type': 'image/png',
        'Cache-Control': 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400',
      },
    });
  } catch (error) {
    console.error('thumbnail render failed', { error: String(error) });
    return new Response('Thumbnail unavailable', { status: 500, headers: { 'Cache-Control': 'no-store' } });
  }
}
