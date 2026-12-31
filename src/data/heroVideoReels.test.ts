import { describe, expect, it } from 'vitest';
import { HERO_VIDEO_REELS, buildPrivacyEnhancedEmbedUrl } from './heroVideoReels';

describe('HERO_VIDEO_REELS catalog', () => {
  it('defines exactly 5 split-screen reels starting with the platform walkthrough', () => {
    expect(HERO_VIDEO_REELS).toHaveLength(5);
    expect(HERO_VIDEO_REELS[0].id).toBe('reel-01-how-it-works');
    expect(HERO_VIDEO_REELS[0].shortTab).toBe('How UtP Works');
  });

  it('includes valid local MP4 paths, posters, 4 caption beats, and attributed fair-use clips on every reel', () => {
    for (const reel of HERO_VIDEO_REELS) {
      expect(reel.videoSrc).toMatch(/^\/videos\/reels\/reel-0[1-5]-[a-z0-9-]+\.mp4$/);
      expect(reel.posterSrc).toMatch(/^\/videos\/posters\/reel-0[1-5]-[a-z0-9-]+\.jpg$/);
      expect(reel.durationSec).toBeGreaterThanOrEqual(10);
      expect(reel.durationSec).toBeLessThanOrEqual(30);
      expect(reel.captions.length).toBeGreaterThanOrEqual(4);
      expect(reel.sourceClips.length).toBeGreaterThanOrEqual(2);
      for (const clip of reel.sourceClips) {
        expect(clip.videoId).toMatch(/^[A-Za-z0-9_-]{11}$/);
        expect(clip.endSec).toBeGreaterThan(clip.startSec);
        const embed = buildPrivacyEnhancedEmbedUrl(clip);
        expect(embed).toContain(`https://www.youtube-nocookie.com/embed/${clip.videoId}`);
        expect(embed).toContain(`start=${clip.startSec}`);
      }
    }
  });
});
