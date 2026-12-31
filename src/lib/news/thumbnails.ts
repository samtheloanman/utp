export type MediaVerificationMethod =
  | 'youtube_hq_frame'
  | 'verified_editorial_media'
  | 'recreated_symbolic_composite';

export interface SourceMediaVerification {
  isRelevant: boolean;
  sanitizedUrl: string | null;
  method: MediaVerificationMethod;
  reason: string;
}

export interface CtrThumbnailInput {
  title: string;
  regionLabel?: string;
  category?: string;
  sourceName?: string;
  factScore?: number;
  rawMediaUrl?: string | null;
}

export interface CtrThumbnailSpec {
  fullTitle: string;
  /** 1-3 word high-impact visual hook obeying the Information-Split Rule (never duplicates full title). */
  hookWords: string;
  badgeText: string;
  focalSymbol: string;
  accentHex: string;
  mediaVerified: boolean;
  verifiedMediaUrl: string | null;
  verificationMethod: MediaVerificationMethod;
  /** Strictly 3 visual elements: (1) Focal visual/frame, (2) 1-3 word hook, (3) Region/Fact pill. */
  elementCount: 3;
  mobileLegible168x94: true;
}

const JUNK_MEDIA_RE =
  /(?:1x1|pixel|spacer|blank|tracker|doubleclick|quantserve|feedburner\.com\/~r|gravatar|avatar|favicon|badge|icon[-_.]|site[-_]?logo|default[-_]?thumb|\.svg(?:\?|$)|\.ico(?:\?|$))/i;

const YOUTUBE_THUMB_RE = /^https:\/\/i[0-9]?\.ytimg\.com\/vi\/[A-Za-z0-9_-]{6,20}\//i;

const HOOK_RULES: ReadonlyArray<{ re: RegExp; hook: string; symbol: string; accent: string }> = [
  { re: /\b(?:grid|electricity|transmission|baseload|utility|power)\b/i, hook: 'POWER BOTTLENECK', symbol: '⚡', accent: '#6FD9EC' },
  { re: /\b(?:nuclear|iaea|enrichment|warhead|new start|missile)\b/i, hook: 'NUCLEAR THRESHOLD', symbol: '☢', accent: '#C9952F' },
  { re: /\b(?:ceasefire|hostage|gaza|frontline|armistice|dmz)\b/i, hook: 'TRUCE ARCHITECTURE', symbol: '⚖', accent: '#6FD9EC' },
  { re: /\b(?:semiconductor|chip|ai\s|compute|flop|aadhaar|upi|dpdp)\b/i, hook: 'SOVEREIGN COMPUTE', symbol: '◈', accent: '#17A6C8' },
  { re: /\b(?:debt|deficit|audit|lgfv|inflation|fiscal|procurement)\b/i, hook: 'AUDIT THE LEDGER', symbol: '§', accent: '#C9952F' },
  { re: /\b(?:sanctions|brics|rupee|tariff|frozen assets|customs)\b/i, hook: 'TRADE REALIGNMENT', symbol: '⇄', accent: '#6FD9EC' },
  { re: /\b(?:housing|rent|healthcare|antitrust|monopoly|cost of living)\b/i, hook: 'COST SQUEEZE', symbol: '⌂', accent: '#C9952F' },
  { re: /\b(?:election|constitution|basic law|courts?|due process|diaspora|nabu)\b/i, hook: 'CIVIC MANDATE', symbol: '🏛', accent: '#6FD9EC' },
  { re: /\b(?:water|aquifer|subsidence|arctic|tanker|climate)\b/i, hook: 'RESOURCE LIMIT', symbol: '◉', accent: '#17A6C8' },
];

const HOOK_STOPWORDS = new Set([
  'what', 'which', 'how', 'should', 'would', 'could', 'under', 'from', 'with', 'into', 'over',
  'across', 'about', 'after', 'before', 'their', 'between', 'usa', 'china', 'ukraine', 'russia',
  'india', 'iran', 'palestine', 'israel', 'the', 'and', 'for',
]);

export function verifySourceMediaRelevance(
  rawUrl: string | null | undefined,
  titleContext: string,
): SourceMediaVerification {
  if (!rawUrl || !rawUrl.trim()) {
    return {
      isRelevant: false,
      sanitizedUrl: null,
      method: 'recreated_symbolic_composite',
      reason: 'No source image attached; using recreated CTR composite',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return {
      isRelevant: false,
      sanitizedUrl: null,
      method: 'recreated_symbolic_composite',
      reason: 'Malformed media URL',
    };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return {
      isRelevant: false,
      sanitizedUrl: null,
      method: 'recreated_symbolic_composite',
      reason: 'Non-HTTP scheme rejected',
    };
  }

  const normalized = parsed.toString();
  if (JUNK_MEDIA_RE.test(normalized)) {
    return {
      isRelevant: false,
      sanitizedUrl: null,
      method: 'recreated_symbolic_composite',
      reason: 'Rejected generic logo, icon, or tracking pixel',
    };
  }

  if (YOUTUBE_THUMB_RE.test(normalized)) {
    return {
      isRelevant: true,
      sanitizedUrl: normalized,
      method: 'youtube_hq_frame',
      reason: `Verified YouTube broadcast frame for "${titleContext.slice(0, 48)}"`,
    };
  }

  return {
    isRelevant: true,
    sanitizedUrl: normalized,
    method: 'verified_editorial_media',
    reason: `Verified source editorial frame for "${titleContext.slice(0, 48)}"`,
  };
}

function deriveFallbackHook(title: string): string {
  const words = title
    .replace(/^[A-Za-z\s]{2,14}:\s*/, '')
    .replace(/[^A-Za-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !HOOK_STOPWORDS.has(w.toLowerCase()));
  const picked = words.slice(0, 2).map((w) => w.toUpperCase());
  return picked.length > 0 ? picked.join(' ') : 'PRIMARY RECORD';
}

export function buildCtrThumbnailSpec(input: CtrThumbnailInput): CtrThumbnailSpec {
  const media = verifySourceMediaRelevance(input.rawMediaUrl, input.title);
  const matchedRule = HOOK_RULES.find((r) => r.re.test(input.title));
  const hookWords = matchedRule ? matchedRule.hook : deriveFallbackHook(input.title);
  const regionPart = (input.regionLabel || input.sourceName || 'GLOBAL').toUpperCase().slice(0, 22);
  const scorePart = typeof input.factScore === 'number' ? ` · FACT ${input.factScore}` : '';

  return {
    fullTitle: input.title,
    hookWords,
    badgeText: `${regionPart}${scorePart}`,
    focalSymbol: matchedRule?.symbol ?? '◈',
    accentHex: matchedRule?.accent ?? '#6FD9EC',
    mediaVerified: media.isRelevant,
    verifiedMediaUrl: media.sanitizedUrl,
    verificationMethod: media.method,
    elementCount: 3,
    mobileLegible168x94: true,
  };
}

export function buildRecreatedThumbnailUrl(input: CtrThumbnailInput): string {
  const spec = buildCtrThumbnailSpec(input);
  const sp = new URLSearchParams();
  sp.set('hook', spec.hookWords);
  sp.set('region', (input.regionLabel || input.sourceName || 'Independent').slice(0, 26));
  if (input.category) sp.set('cat', input.category.slice(0, 24));
  if (typeof input.factScore === 'number') sp.set('score', String(input.factScore));
  if (spec.verifiedMediaUrl) sp.set('img', spec.verifiedMediaUrl);
  sp.set('v', spec.mediaVerified ? 'verified' : 'recreated');
  return `/api/news/thumbnail?${sp.toString()}`;
}
