import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { resolveTopicImage } from './topicMedia';

describe('resolveTopicImage', () => {
  it('maps seeded regional ballot UUIDs to dedicated local editorial photos', () => {
    expect(
      resolveTopicImage({
        id: 'c8010000-0000-4000-8000-000000000001',
        title: 'USA: How should regulators allocate electric grid upgrade costs driven by hyperscale AI data centers?',
        category: 'Economy',
      }),
    ).toBe('/images/topics/topic-ai-grid.jpg');

    expect(
      resolveTopicImage({
        id: 'c8010000-0000-4000-8000-000000000005',
        title: 'China: Which diplomatic and maritime mechanism best reduces military escalation risk?',
        category: 'Wars & Peace',
      }),
    ).toBe('/images/topics/topic-maritime-diplomacy.jpg');
  });

  it('matches global priority ballots by title keywords', () => {
    expect(
      resolveTopicImage({
        id: '6594fbbf-564f-43de-a492-731e88749b21',
        title: 'Create an international AI safety body with binding authority over frontier models?',
        category: 'Technology',
      }),
    ).toBe('/images/topics/topic-ai-frontier-compute.jpg');

    expect(
      resolveTopicImage({
        id: '75dd77a6-68ed-4c5d-a3e7-6eb7f72a64fe',
        title: 'Require annual asset disclosure for all federal judges and spouses?',
        category: 'Governance',
      }),
    ).toBe('/images/topics/topic-courts-anticorruption.jpg');
  });

  it('falls back cleanly by category and default without returning unresolvable IDs', () => {
    expect(resolveTopicImage({ id: 'unknown', title: 'Untitled', category: 'Climate' })).toBe(
      '/images/topics/topic-energy-reconstruction.jpg',
    );
    expect(resolveTopicImage({ id: '', title: '', category: '' })).toMatch(/^\/images\/topics\/.+\.jpg$/);
  });

  it('resolves every regional ballot c8010000-...-0001..0024 to an existing file in public/images/topics', () => {
    for (let i = 1; i <= 24; i += 1) {
      const id = `c8010000-0000-4000-8000-${String(i).padStart(12, '0')}`;
      const rel = resolveTopicImage({ id, category: 'Economy' });
      const abs = join(process.cwd(), 'public', rel.replace(/^\//, ''));
      expect(existsSync(abs), `Missing topic photo ${rel} for ${id}`).toBe(true);
    }
  });
});
