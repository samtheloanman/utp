export interface TopicMediaTarget {
  id: string;
  title?: string;
  category?: string;
}

/**
 * Exact per-ballot editorial image map for all seeded regional and global Priority Topics.
 * All assets are served locally from /images/topics/ to guarantee zero ORB/CORS/CDN failures.
 */
const BALLOT_ID_IMAGE_MAP: Readonly<Record<string, string>> = {
  // 24 Regional Priority Ballots (c8010000-...-0001..0024)
  'c8010000-0000-4000-8000-000000000001': '/images/topics/topic-ai-grid.jpg',
  'c8010000-0000-4000-8000-000000000002': '/images/topics/topic-us-capitol-budget.jpg',
  'c8010000-0000-4000-8000-000000000003': '/images/topics/topic-housing-healthcare.jpg',
  'c8010000-0000-4000-8000-000000000004': '/images/topics/topic-semiconductors-supply.jpg',
  'c8010000-0000-4000-8000-000000000005': '/images/topics/topic-maritime-diplomacy.jpg',
  'c8010000-0000-4000-8000-000000000006': '/images/topics/topic-china-economy.jpg',
  'c8010000-0000-4000-8000-000000000007': '/images/topics/topic-ukraine-diplomacy.jpg',
  'c8010000-0000-4000-8000-000000000008': '/images/topics/topic-energy-reconstruction.jpg',
  'c8010000-0000-4000-8000-000000000009': '/images/topics/topic-courts-anticorruption.jpg',
  'c8010000-0000-4000-8000-000000000010': '/images/topics/topic-arms-control.jpg',
  'c8010000-0000-4000-8000-000000000011': '/images/topics/topic-humanitarian-relief.jpg',
  'c8010000-0000-4000-8000-000000000012': '/images/topics/topic-arctic-energy.jpg',
  'c8010000-0000-4000-8000-000000000013': '/images/topics/topic-semiconductors-supply.jpg',
  'c8010000-0000-4000-8000-000000000014': '/images/topics/topic-india-digital.jpg',
  'c8010000-0000-4000-8000-000000000015': '/images/topics/topic-energy-reconstruction.jpg',
  'c8010000-0000-4000-8000-000000000016': '/images/topics/topic-middle-east-diplomacy.jpg',
  'c8010000-0000-4000-8000-000000000017': '/images/topics/topic-ai-grid.jpg',
  'c8010000-0000-4000-8000-000000000018': '/images/topics/topic-courts-anticorruption.jpg',
  'c8010000-0000-4000-8000-000000000019': '/images/topics/topic-humanitarian-relief.jpg',
  'c8010000-0000-4000-8000-000000000020': '/images/topics/topic-israel-civic.jpg',
  'c8010000-0000-4000-8000-000000000021': '/images/topics/topic-arms-control.jpg',
  'c8010000-0000-4000-8000-000000000022': '/images/topics/topic-middle-east-diplomacy.jpg',
  'c8010000-0000-4000-8000-000000000023': '/images/topics/topic-israel-civic.jpg',
  'c8010000-0000-4000-8000-000000000024': '/images/topics/topic-housing-healthcare.jpg',
};

const KEYWORD_IMAGE_RULES: ReadonlyArray<{ pattern: RegExp; src: string }> = [
  { pattern: /\b(electric grid|data center|hyperscale|electricity|power tariff|subsidence)\b/i, src: '/images/topics/topic-ai-grid.jpg' },
  { pattern: /\b(frontier ai|ai safety|flop|compute|artificial intelligence)\b/i, src: '/images/topics/topic-ai-frontier-compute.jpg' },
  { pattern: /\b(semiconductor|critical-mineral|supply chain|brics|tariff)\b/i, src: '/images/topics/topic-semiconductors-supply.jpg' },
  { pattern: /\b(taiwan strait|south china sea|maritime)\b/i, src: '/images/topics/topic-maritime-diplomacy.jpg' },
  { pattern: /\b(lgfv|china|household consumption)\b/i, src: '/images/topics/topic-china-economy.jpg' },
  { pattern: /\b(ukraine|hostilities|ceasefire)\b/i, src: '/images/topics/topic-ukraine-diplomacy.jpg' },
  { pattern: /\b(reconstruction|energy-grid|solar|water\/grid)\b/i, src: '/images/topics/topic-energy-reconstruction.jpg' },
  { pattern: /\b(new start|arms-control|nuclear arms|treaty)\b/i, src: '/images/topics/topic-arms-control.jpg' },
  { pattern: /\b(arctic|oil-tanker|shipping lane|energy trade)\b/i, src: '/images/topics/topic-arctic-energy.jpg' },
  { pattern: /\b(aadhaar|upi|dpdp|india)\b/i, src: '/images/topics/topic-india-digital.jpg' },
  { pattern: /\b(iran|iaea|enrichment|nuclear verification)\b/i, src: '/images/topics/topic-middle-east-diplomacy.jpg' },
  { pattern: /\b(gaza|humanitarian|sudan|refugee|asylum|displaced|climate-displaced)\b/i, src: '/images/topics/topic-humanitarian-relief.jpg' },
  { pattern: /\b(israel|jerusalem|west bank|basic laws)\b/i, src: '/images/topics/topic-israel-civic.jpg' },
  { pattern: /\b(rent|housing|healthcare|grocery|price gouging|inflation)\b/i, src: '/images/topics/topic-housing-healthcare.jpg' },
  { pattern: /\b(judge|judges|lobbyist|audit|corruption|judicial|civic|civil liberties)\b/i, src: '/images/topics/topic-courts-anticorruption.jpg' },
  { pattern: /\b(debt|congress|budget|federal)\b/i, src: '/images/topics/topic-us-capitol-budget.jpg' },
];

const CATEGORY_IMAGE_MAP: Readonly<Record<string, string>> = {
  Technology: '/images/topics/topic-ai-frontier-compute.jpg',
  Economy: '/images/topics/topic-housing-healthcare.jpg',
  Governance: '/images/topics/topic-us-capitol-budget.jpg',
  'Wars & Peace': '/images/topics/topic-arms-control.jpg',
  Rights: '/images/topics/topic-humanitarian-relief.jpg',
  Climate: '/images/topics/topic-energy-reconstruction.jpg',
  Health: '/images/topics/topic-housing-healthcare.jpg',
  Education: '/images/topics/topic-courts-anticorruption.jpg',
};

const DEFAULT_TOPIC_IMAGE = '/images/topics/topic-arms-control.jpg';

/**
 * Resolves a reliable local editorial photograph path for any home-page Priority Topic ballot.
 */
export function resolveTopicImage(ballot: TopicMediaTarget): string {
  const normalizedId = ballot.id?.trim().toLowerCase();
  if (normalizedId && BALLOT_ID_IMAGE_MAP[normalizedId]) {
    return BALLOT_ID_IMAGE_MAP[normalizedId];
  }

  const title = ballot.title?.trim() ?? '';
  if (title) {
    for (const rule of KEYWORD_IMAGE_RULES) {
      if (rule.pattern.test(title)) {
        return rule.src;
      }
    }
  }

  const category = ballot.category?.trim() ?? '';
  if (category && CATEGORY_IMAGE_MAP[category]) {
    return CATEGORY_IMAGE_MAP[category];
  }

  return DEFAULT_TOPIC_IMAGE;
}
