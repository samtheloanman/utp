import { describe, expect, it } from 'vitest';
import {
  EIGHT_TARGET_REGIONS,
  REGIONAL_PRIORITY_TOPICS,
  getTopicsByRegion,
  type TargetRegionKey,
} from './regionalPriorityTopics';
import { NEWS_SOURCES } from '@/lib/news/sources';
import { countLoadedTerms } from '@/lib/news/analysis';

const UUID_V4_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

describe('8-Country / 24-Topic Balanced Civic & News Catalog', () => {
  it('defines at least 24 topics (>= 3 per country/region) across USA, China, Ukraine, Russia, India, Iran, Palestine, and Israel', () => {
    const expectedRegions: TargetRegionKey[] = [
      'usa',
      'china',
      'ukraine',
      'russia',
      'india',
      'iran',
      'palestine',
      'israel',
    ];
    expect(EIGHT_TARGET_REGIONS.map((r) => r.key)).toEqual(expectedRegions);
    expect(REGIONAL_PRIORITY_TOPICS.length).toBeGreaterThanOrEqual(24);

    for (const region of expectedRegions) {
      const topics = getTopicsByRegion(region);
      expect(topics.length).toBeGreaterThanOrEqual(3);
    }
  });

  it('enforces valid deterministic UUIDv4s, 4 balanced options, zero loaded rhetoric, and verified regional news feeds on every topic', () => {
    const sourceIds = new Set(NEWS_SOURCES.map((s) => s.id));
    const seenTopicIds = new Set<string>();
    const seenOptionIds = new Set<string>();
    const seenTitles = new Set<string>();

    for (const topic of REGIONAL_PRIORITY_TOPICS) {
      expect(UUID_V4_RE.test(topic.id)).toBe(true);
      expect(seenTopicIds.has(topic.id)).toBe(false);
      seenTopicIds.add(topic.id);

      expect(seenTitles.has(topic.title)).toBe(false);
      seenTitles.add(topic.title);

      expect(topic.options).toHaveLength(4);
      expect(topic.primaryReferences.length).toBeGreaterThanOrEqual(1);
      expect(topic.regionalSourceIds.length).toBeGreaterThanOrEqual(2);

      for (const sid of topic.regionalSourceIds) {
        expect(sourceIds.has(sid)).toBe(true);
      }

      const fullCopy = [
        topic.title,
        topic.description,
        ...topic.options.map((o) => o.optionText),
      ].join(' ');
      expect(countLoadedTerms(fullCopy)).toBe(0);

      topic.options.forEach((opt, idx) => {
        expect(UUID_V4_RE.test(opt.id)).toBe(true);
        expect(seenOptionIds.has(opt.id)).toBe(false);
        seenOptionIds.add(opt.id);
        expect(opt.sortOrder).toBe(idx);
        expect(opt.optionText.length).toBeGreaterThan(18);
      });
    }

    // Verify dedicated regional HTTP-200 probed outlets exist in NEWS_SOURCES
    for (const requiredFeed of [
      'sixth-tone-china',
      'euromaidan-press',
      'ukrainska-pravda',
      'meduza-en',
      'moscow-times',
      'firstpost-yt',
      'scroll-india',
      'iran-intl-en',
      'al-monitor',
      '972-mag',
      'electronic-intifada',
      'jpost-israel',
    ]) {
      expect(sourceIds.has(requiredFeed)).toBe(true);
    }
  });
});
