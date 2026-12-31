import {
  HISTORICAL_1000_TUPLES,
  CONTEMPORARY_1000_TUPLES,
  RawMindTuple,
} from '@/data/mindsRosterData';

export const MIND_DOMAINS = [
  'Physics & Cosmology',
  'AI & Compute',
  'Finance & Macroeconomics',
  'Energy, Grid & Climate',
  'Mathematics & Engineering',
  'Biology & Medicine',
  'Philosophy, Ethics & Literature',
  'Statecraft, Law & Civil Rights',
] as const;

export type MindDomain = (typeof MIND_DOMAINS)[number];
export type MindEra = 'historical_1000' | 'contemporary_1000';

export const MANDATORY_SIMULATION_DISCLOSURE =
  'AI Simulation Grounded in Published Works — Not a Personal or Live Endorsement';

export interface MindProfile {
  rank: number;
  slug: string;
  name: string;
  era: MindEra;
  domain: MindDomain;
  contextLine: string;
  signatureFramework: string;
  publishedAnchor: string;
  avatarUrl: string;
  shortVideoSrc?: string;
  shortPosterSrc?: string;
  simulationDisclosure: string;
}

export interface BiographyShortSpec {
  slug: string;
  name: string;
  years: string;
  domain: MindDomain;
  videoSrc: string;
  posterSrc: string;
  durationSec: number;
  aspectRatio: '9:16';
  hookLine: string;
  publishedAnchor: string;
}

export const FEATURED_BIOGRAPHY_SHORTS: readonly BiographyShortSpec[] = [
  {
    slug: 'nikola-tesla',
    name: 'Nikola Tesla',
    years: '1856–1943',
    domain: 'Physics & Cosmology',
    videoSrc: '/videos/shorts/nikola-tesla-60s.mp4',
    posterSrc: '/videos/posters/bio-nikola-tesla.jpg',
    durationSec: 60,
    aspectRatio: '9:16',
    hookLine: 'How rotating magnetic fields and polyphase AC electrified modern civilization in 60 seconds.',
    publishedAnchor: 'A New System of Alternating Current Motors and Transformers (1888)',
  },
  {
    slug: 'mahatma-gandhi',
    name: 'Mahatma Gandhi',
    years: '1869–1948',
    domain: 'Statecraft, Law & Civil Rights',
    videoSrc: '/videos/shorts/mahatma-gandhi-60s.mp4',
    posterSrc: '/videos/posters/bio-mahatma-gandhi.jpg',
    durationSec: 60,
    aspectRatio: '9:16',
    hookLine: 'From a 240-mile walk to the Arabian Sea to a global method of nonviolent civic accountability.',
    publishedAnchor: 'Hind Swaraj & The Story of My Experiments with Truth (1927)',
  },
  {
    slug: 'nelson-mandela',
    name: 'Nelson Mandela',
    years: '1918–2013',
    domain: 'Statecraft, Law & Civil Rights',
    videoSrc: '/videos/shorts/nelson-mandela-60s.mp4',
    posterSrc: '/videos/posters/bio-nelson-mandela.jpg',
    durationSec: 60,
    aspectRatio: '9:16',
    hookLine: 'Twenty-seven years in stone confinement transformed into a constitutional republic for every citizen.',
    publishedAnchor: 'Long Walk to Freedom & Rivonia Trial Statement (1964)',
  },
] as const;

const SHORT_BY_SLUG = new Map(FEATURED_BIOGRAPHY_SHORTS.map((s) => [s.slug, s]));

function hydrateTuple(tuple: RawMindTuple, era: MindEra, rank: number): MindProfile {
  const [slug, name, domainIdx, contextAndFramework, publishedAnchor] = tuple;
  const domain = MIND_DOMAINS[domainIdx] ?? MIND_DOMAINS[0];
  const parts = contextAndFramework.split('·').map((s) => s.trim());
  const contextLine = parts[0] || (era === 'historical_1000' ? 'Historical Archive' : 'Contemporary Research');
  const signatureFramework = parts[1] || contextAndFramework;
  const shortSpec = SHORT_BY_SLUG.get(slug);

  return {
    rank,
    slug,
    name,
    era,
    domain,
    contextLine,
    signatureFramework,
    publishedAnchor,
    avatarUrl: shortSpec
      ? shortSpec.posterSrc
      : `/api/minds/avatar?slug=${encodeURIComponent(slug)}`,
    shortVideoSrc: shortSpec?.videoSrc,
    shortPosterSrc: shortSpec?.posterSrc,
    simulationDisclosure: MANDATORY_SIMULATION_DISCLOSURE,
  };
}

let cachedMinds: MindProfile[] | null = null;
let cachedMap: Map<string, MindProfile> | null = null;

export function getAllMinds(): MindProfile[] {
  if (!cachedMinds) {
    const historical = HISTORICAL_1000_TUPLES.map((t, idx) =>
      hydrateTuple(t, 'historical_1000', idx + 1),
    );
    const contemporary = CONTEMPORARY_1000_TUPLES.map((t, idx) =>
      hydrateTuple(t, 'contemporary_1000', idx + 1),
    );
    cachedMinds = [...historical, ...contemporary];
    cachedMap = new Map(cachedMinds.map((m) => [m.slug, m]));
  }
  return cachedMinds;
}

export function getMindBySlug(slug: string): MindProfile | undefined {
  if (!cachedMap) {
    getAllMinds();
  }
  return cachedMap?.get(slug);
}

export interface MindSearchFilter {
  era?: MindEra | 'all';
  domain?: MindDomain | 'all';
  query?: string;
  limit?: number;
}

export function searchMinds(filter: MindSearchFilter = {}): MindProfile[] {
  const all = getAllMinds();
  const q = (filter.query || '').trim().toLowerCase();
  const era = filter.era || 'all';
  const domain = filter.domain || 'all';

  const matches = all.filter((m) => {
    if (era !== 'all' && m.era !== era) return false;
    if (domain !== 'all' && m.domain !== domain) return false;
    if (!q) return true;
    return (
      m.name.toLowerCase().includes(q) ||
      m.signatureFramework.toLowerCase().includes(q) ||
      m.publishedAnchor.toLowerCase().includes(q) ||
      m.contextLine.toLowerCase().includes(q)
    );
  });

  if (typeof filter.limit === 'number' && filter.limit > 0) {
    return matches.slice(0, filter.limit);
  }
  return matches;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function buildMindAvatarSvg(mind: MindProfile): string {
  const initials = mind.name
    .replace(/\([^)]*\)/g, '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  let hash = 0;
  for (let i = 0; i < mind.slug.length; i += 1) {
    hash = (hash * 31 + mind.slug.charCodeAt(i)) >>> 0;
  }

  const palettes: ReadonlyArray<readonly [string, string, string]> = [
    ['#082A33', '#0E7C96', '#6FD9EC'],
    ['#06323E', '#17A6C8', '#C9952F'],
    ['#0A5466', '#1F9D6B', '#BFEAF3'],
    ['#082A33', '#0A5466', '#F7EDD6'],
  ];
  const [bgA, bgB, accent] = palettes[hash % palettes.length];
  const eraBadge = mind.era === 'historical_1000' ? 'H' : 'C';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160" width="160" height="160" role="img" aria-label="${escapeXml(mind.name)}">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${bgA}" />
      <stop offset="100%" stop-color="${bgB}" />
    </linearGradient>
  </defs>
  <rect width="160" height="160" rx="80" fill="url(#g)" />
  <circle cx="80" cy="80" r="72" fill="none" stroke="${accent}" stroke-opacity="0.42" stroke-width="2" />
  <circle cx="80" cy="64" r="24" fill="${accent}" fill-opacity="0.18" stroke="${accent}" stroke-opacity="0.55" stroke-width="1.5" />
  <path d="M38 134 C46 104, 114 104, 122 134" fill="${accent}" fill-opacity="0.15" stroke="${accent}" stroke-opacity="0.45" stroke-width="1.5" />
  <text x="80" y="91" text-anchor="middle" font-family="Schibsted Grotesk, system-ui, sans-serif" font-weight="800" font-size="38" fill="#FFFFFF" letter-spacing="-1">${escapeXml(initials)}</text>
  <circle cx="128" cy="32" r="14" fill="#082A33" stroke="${accent}" stroke-width="1.5" />
  <text x="128" y="37" text-anchor="middle" font-family="JetBrains Mono, monospace" font-weight="700" font-size="12" fill="${accent}">${eraBadge}</text>
</svg>`;
}
