import { describe, expect, it } from 'vitest';
import {
  getAllMinds,
  getMindBySlug,
  searchMinds,
  buildMindAvatarSvg,
  FEATURED_BIOGRAPHY_SHORTS,
  MIND_DOMAINS,
} from './catalog';
import { simulateCitedDebate, DEBATE_TOPICS } from './debateEngine';

describe('2,000-Minds Catalog & Avatar Registry', () => {
  it('contains exactly 2,000 distinct real minds split into 1,000 historical and 1,000 contemporary', () => {
    const all = getAllMinds();
    expect(all).toHaveLength(2000);

    const historical = all.filter((m) => m.era === 'historical_1000');
    const contemporary = all.filter((m) => m.era === 'contemporary_1000');
    expect(historical).toHaveLength(1000);
    expect(contemporary).toHaveLength(1000);

    const uniqueSlugs = new Set(all.map((m) => m.slug));
    const uniqueNames = new Set(all.map((m) => m.name.toLowerCase()));
    expect(uniqueSlugs.size).toBe(2000);
    expect(uniqueNames.size).toBe(2000);
  });

  it('includes flagship historical figures (Gandhi, Nelson Mandela, Nikola Tesla) with 60s 9:16 Shorts and cited frameworks', () => {
    const tesla = getMindBySlug('nikola-tesla');
    const gandhi = getMindBySlug('mahatma-gandhi');
    const mandela = getMindBySlug('nelson-mandela');

    expect(tesla?.era).toBe('historical_1000');
    expect(gandhi?.era).toBe('historical_1000');
    expect(mandela?.era).toBe('historical_1000');
    expect(tesla?.shortVideoSrc).toBe('/videos/shorts/nikola-tesla-60s.mp4');
    expect(gandhi?.shortVideoSrc).toBe('/videos/shorts/mahatma-gandhi-60s.mp4');
    expect(mandela?.shortVideoSrc).toBe('/videos/shorts/nelson-mandela-60s.mp4');
    expect(FEATURED_BIOGRAPHY_SHORTS).toHaveLength(3);
  });

  it('attaches deterministic avatar URLs, published anchors, and mandatory simulation disclosures to all 2,000 minds', () => {
    const all = getAllMinds();
    for (const mind of all) {
      expect(mind.avatarUrl.length).toBeGreaterThan(10);
      expect(mind.publishedAnchor.length).toBeGreaterThan(6);
      expect(mind.signatureFramework.length).toBeGreaterThan(8);
      expect(mind.simulationDisclosure).toContain('AI Simulation Grounded in Published Works');
      expect(MIND_DOMAINS).toContain(mind.domain);
    }
  });

  it('escapes names placed in the avatar SVG', () => {
    const mind = { ...getMindBySlug('nikola-tesla')!, name: '"><script>x</script> &Co' };
    const svg = buildMindAvatarSvg(mind);
    expect(svg).not.toContain('<script>');
    expect(svg).toContain('aria-label="&quot;&gt;&lt;script&gt;x&lt;/script&gt; &amp;Co"');
  });

  it('filters minds by era, domain, and search query', () => {
    const physics = searchMinds({ era: 'historical_1000', domain: 'Physics & Cosmology', query: 'Tesla' });
    expect(physics.some((m) => m.slug === 'nikola-tesla')).toBe(true);

    const modernAi = searchMinds({ era: 'contemporary_1000', domain: 'AI & Compute', query: '' });
    expect(modernAi.length).toBeGreaterThan(50);
  });
});

describe('Cited Multi-Mind AI Debate Engine', () => {
  it('names each person’s published work and never writes an argument for them', () => {
    const topic = DEBATE_TOPICS[0];
    const result = simulateCitedDebate({
      topicId: topic.id,
      mindSlugs: ['nikola-tesla', 'mahatma-gandhi', 'terence-tao'],
    });

    expect(result.participants).toHaveLength(3);
    expect(result.rounds).toHaveLength(1);
    expect(result.correlatedCommonGround).toMatch(/^None stated/);
    expect(result.disclosure).toContain('AI Simulation Grounded in Published Works');
    for (const round of result.rounds) {
      for (const turn of round.turns) {
        expect(turn.citedWork.length).toBeGreaterThan(5);
        expect(turn.argument).toBe(
          `No sourced position from ${turn.mindName} on this question is on file. Published work on record: ${turn.citedWork}.`,
        );
      }
    }
  });
});
