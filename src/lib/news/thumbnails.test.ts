import { describe, expect, it } from 'vitest';
import {
  buildCtrThumbnailSpec,
  buildRecreatedThumbnailUrl,
  verifySourceMediaRelevance,
} from './thumbnails';

describe('Podcast-CTR Thumbnail Recreation & Source-Media Relevance Verifier', () => {
  it('accepts relevant YouTube/editorial photography and rejects tracking pixels, generic logos, and unsafe URLs', () => {
    const ytOk = verifySourceMediaRelevance(
      'https://i2.ytimg.com/vi/abc123XYZ89/hqdefault.jpg',
      'BRICS Payment Corridor & Semiconductor Trade Shifts',
    );
    expect(ytOk.isRelevant).toBe(true);
    expect(ytOk.method).toBe('youtube_hq_frame');

    const rssPhoto = verifySourceMediaRelevance(
      'https://static.propublica.org/images/articles/2026/12/ferc-grid-transmission-substation-1200x675.jpg',
      'FERC Grid Transmission Upgrade Filings',
    );
    expect(rssPhoto.isRelevant).toBe(true);
    expect(rssPhoto.method).toBe('source_media');

    for (const junk of [
      'https://pixel.quantserve.com/pixel/p-123.gif',
      'https://example.com/assets/site-logo-default-avatar.png',
      'https://doubleclick.net/ad/1x1-spacer.png',
      'javascript:alert(1)',
      '',
    ]) {
      const res = verifySourceMediaRelevance(junk, 'Grid Ratepayer Filings');
      expect(res.isRelevant).toBe(false);
    }
  });

  it('enforces the Information-Split Rule (1-3 word hook never duplicating full title), 3-Element Rule, and 168x94 mobile contrast', () => {
    const spec = buildCtrThumbnailSpec({
      title: 'USA: How should regulators allocate electric grid upgrade costs driven by hyperscale AI data centers?',
      regionLabel: 'USA',
      category: 'Economy',
      sourceName: 'The Lever',
      rawMediaUrl: 'https://www.levernews.com/content/images/2026/12/substation-ohio.jpg',
    });

    const wordCount = spec.hookWords.trim().split(/\s+/).length;
    expect(wordCount).toBeGreaterThanOrEqual(1);
    expect(wordCount).toBeLessThanOrEqual(3);
    expect(spec.hookWords.toLowerCase()).not.toBe(spec.fullTitle.toLowerCase());
    expect(spec.elementCount).toBe(3);
    expect(spec.mobileLegible168x94).toBe(true);
    expect(spec.sourceMediaUrl).toContain('levernews.com');
    expect(spec.badgeText).toBe('USA');

    const url = buildRecreatedThumbnailUrl({
      title: spec.fullTitle,
      regionLabel: 'USA',
      category: 'Economy',
      sourceName: 'The Lever',
      rawMediaUrl: 'https://www.levernews.com/content/images/2026/12/substation-ohio.jpg',
    });
    expect(url.startsWith('/api/news/thumbnail?')).toBe(true);
    expect(url).toContain('hook=');
    expect(url).toContain('region=USA');
    expect(url).not.toMatch(/score=|verified/);
  });
});
