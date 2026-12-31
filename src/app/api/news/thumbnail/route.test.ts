// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextRequest } from 'next/server';

const drawn = vi.hoisted(() => ({ markup: [] as string[], failWhen: (_html: string): boolean => false }));
vi.mock('next/og', () => ({
  ImageResponse: class {
    constructor(private element: React.ReactElement) {}
    async arrayBuffer() {
      const html = renderToStaticMarkup(this.element);
      drawn.markup.push(html);
      if (drawn.failWhen(html)) throw new Error('draw failed');
      return new ArrayBuffer(8);
    }
  },
}));

import { GET } from './route';

const get = (query: string) => GET(new NextRequest(`http://localhost/api/news/thumbnail?${query}`));
const img = (host: string) => `img=${encodeURIComponent(`https://${host}/vi/abc123XYZ89/hqdefault.jpg`)}`;

describe('GET /api/news/thumbnail', () => {
  beforeEach(() => {
    drawn.markup = [];
    drawn.failWhen = () => false;
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });
  afterEach(() => vi.restoreAllMocks());

  it('draws no score and no verification claim', async () => {
    const res = await get(`hook=GRID&cat=WIRE&score=96&${img('i.ytimg.com')}`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/png');
    expect(drawn.markup[0]).toContain('WIRE');
    expect(drawn.markup[0]).not.toMatch(/· 96|FACT|VERIFIED|EVIDENCE BRIEF/);
  });

  it.each(['i1', 'i2', 'i3', 'i4'])('accepts YouTube image host %s', async (host) => {
    await get(img(`${host}.ytimg.com`));
    expect(drawn.markup[0]).toContain(`https://${host}.ytimg.com/`);
  });

  it('does not load images from other hosts', async () => {
    await get(img('i5.ytimg.com.evil.example'));
    expect(drawn.markup[0]).not.toContain('<img');
  });

  it('redraws without the image when it fails, and returns an uncached 500 when drawing itself fails', async () => {
    drawn.failWhen = (html) => html.includes('<img');
    expect((await get(img('i.ytimg.com'))).status).toBe(200);
    expect(drawn.markup).toHaveLength(2);

    drawn.failWhen = () => true;
    const res = await get('hook=GRID');
    expect(res.status).toBe(500);
    expect(res.headers.get('cache-control')).toBe('no-store');
  });
});
