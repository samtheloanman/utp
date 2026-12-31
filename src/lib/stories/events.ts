/** Groups stories about the same news event, using only their own titles and excerpts. */

export interface EventInput {
  id: string;
  title: string;
  excerpt: string;
  publishedAt: string;
}

const MAX_SPAN_HOURS = 72;
const MAX_SPAN_MS = MAX_SPAN_HOURS * 3_600_000;
/** How far back assignEvents needs to see. */
export const LOOKBACK_HOURS = 3 * MAX_SPAN_HOURS;
/** Chosen on live headlines; the saved sample in events.test.ts guards it. */
const MIN_SIMILARITY = 0.25;
const MIN_SHARED_WORDS = 3;
const TITLE_WEIGHT = 2;

/** Place names and nationalities, so "Kyiv" and "Ukrainian" both count as Ukraine. */
const PLACES: Record<string, string> = {
  ukraine: 'ukraine ukrainian ukrainians kyiv kiev kharkiv odesa donetsk zaporizhzhia crimea',
  russia: 'russia russian russians moscow kremlin kursk',
  belarus: 'belarus belarusian minsk',
  poland: 'poland polish warsaw',
  finland: 'finland finnish helsinki',
  germany: 'germany german germans berlin',
  france: 'france french paris',
  britain: 'uk britain british london england',
  usa: 'us u.s usa america american americans washington pentagon',
  cuba: 'cuba cuban cubans havana',
  mexico: 'mexico mexican mexicans',
  venezuela: 'venezuela venezuelan caracas',
  colombia: 'colombia colombian bogota',
  israel: 'israel israeli israelis idf knesset',
  palestine: 'palestine palestinian palestinians gaza',
  lebanon: 'lebanon lebanese beirut hezbollah',
  syria: 'syria syrian damascus',
  iraq: 'iraq iraqi baghdad',
  iran: 'iran iranian iranians tehran',
  turkey: 'turkey turkish ankara istanbul',
  yemen: 'yemen yemeni houthi houthis',
  egypt: 'egypt egyptian cairo',
  sudan: 'sudan sudanese khartoum',
  ethiopia: 'ethiopia ethiopian',
  nigeria: 'nigeria nigerian lagos abuja',
  southafrica: 'johannesburg pretoria',
  kenya: 'kenya kenyan nairobi',
  india: 'india indian indians delhi mumbai',
  pakistan: 'pakistan pakistani islamabad',
  bangladesh: 'bangladesh bangladeshi dhaka',
  china: 'china chinese beijing',
  taiwan: 'taiwan taiwanese taipei',
  japan: 'japan japanese tokyo',
  korea: 'korea korean koreans seoul pyongyang',
};
const PLACE_BY_WORD = new Map(
  Object.entries(PLACES).flatMap(([place, words]) => words.split(' ').map((w) => [w, place] as const)),
);

/** Different words outlets use for the same thing. Keys are stems. */
const SYNONYMS: Record<string, string> = {
  truce: 'ceasefire',
  pow: 'prisoner',
  exchange: 'swap',
  blackout: 'outage',
  airstrike: 'strike',
  zelenskyy: 'zelensky',
};

const STOPWORDS = new Set(
  `a about after against ahead all also amid among an and are as at be been before being between but by can could
  did do does during each for from had has have he her his how if in into is it its just may more most new no not
  now of off on one or other our out over own said say says she should since so some still such than that the their
  them then there these they this those through to two under until up was we were what when where which while who
  why will with would you your year day week month people first last time state continue reading read post appeared
  january december wednesday tuesday monday thursday friday saturday sunday report news live video watch`.split(/\s+/),
);

function stem(word: string): string {
  const base = word.length > 3 ? word.replace(/ies$/, 'y').replace(/([^s])s$/, '$1') : word;
  return SYNONYMS[base] ?? base;
}

interface Doc {
  at: number;
  weights: Map<string, number>;
  names: Set<string>;
  titlePlaces: Set<string>;
}

interface Word {
  raw: string;
  key: string;
}

function wordsOf(text: string): Word[] {
  return (text.match(/[\p{L}\p{N}][\p{L}\p{N}.-]*[\p{L}\p{N}]|\p{L}/gu) ?? []).flatMap((raw) => {
    const lower = raw.toLowerCase();
    // "us" the pronoun is not the country.
    const place = raw === 'us' ? undefined : PLACE_BY_WORD.get(lower);
    return STOPWORDS.has(lower) || lower.length < 2 ? [] : [{ raw, key: place ?? stem(lower) }];
  });
}

/** Weighs each story's words by how rare they are among all the stories. */
function toDocs(stories: readonly EventInput[]): Doc[] {
  const parsed = stories.map((s) => ({ title: wordsOf(s.title), body: wordsOf(s.excerpt) }));
  const documentCount = new Map<string, number>();
  const seenLowercase = new Set<string>();
  for (const { title, body } of parsed) {
    for (const key of new Set([...title, ...body].map((w) => w.key))) documentCount.set(key, (documentCount.get(key) ?? 0) + 1);
    for (const w of [...title, ...body]) if (/^\p{Ll}/u.test(w.raw)) seenLowercase.add(w.key);
  }
  const places = new Set(Object.keys(PLACES));
  return parsed.map(({ title, body }, i) => {
    const weights = new Map<string, number>();
    const titleKeys = new Set(title.map((w) => w.key));
    for (const key of new Set([...titleKeys, ...body.map((w) => w.key)])) {
      const rarity = Math.log((stories.length + 1) / (documentCount.get(key) ?? 1));
      weights.set(key, rarity * (titleKeys.has(key) ? TITLE_WEIGHT : 1));
    }
    const norm = Math.hypot(...weights.values()) || 1;
    for (const [key, weight] of weights) weights.set(key, weight / norm);
    return {
      at: Date.parse(stories[i].publishedAt),
      weights,
      // Headlines capitalize every word, so a name is a word never written in lower case.
      names: new Set([...title, ...body].filter((w) => /^\p{Lu}/u.test(w.raw) && !seenLowercase.has(w.key)).map((w) => w.key)),
      titlePlaces: new Set([...titleKeys].filter((key) => places.has(key))),
    };
  });
}

/** How alike two stories are, from 0 to 1; 0 when they cannot be the same event. */
function similarity(a: Doc, b: Doc): number {
  if (Math.abs(a.at - b.at) > MAX_SPAN_MS) return 0;
  if (a.titlePlaces.size && b.titlePlaces.size && ![...a.titlePlaces].some((p) => b.titlePlaces.has(p))) return 0;
  let score = 0;
  let shared = 0;
  let sharesName = false;
  for (const [key, weight] of a.weights) {
    const other = b.weights.get(key);
    if (other === undefined) continue;
    score += weight * other;
    shared += 1;
    sharesName ||= a.names.has(key) && b.names.has(key);
  }
  return sharesName && shared >= MIN_SHARED_WORDS ? score : 0;
}

function fitsOneEvent(times: number[]): boolean {
  return Math.max(...times) - Math.min(...times) <= MAX_SPAN_MS;
}

/**
 * Returns groups of stories, most similar pairs joined first. Two groups join only
 * when their stories are alike on average, so one loose link cannot chain unrelated events.
 */
export function groupEvents<T extends EventInput>(stories: readonly T[]): T[][] {
  const docs = toDocs(stories);
  const pairs: Array<{ i: number; j: number; score: number }> = [];
  for (let i = 0; i < docs.length; i++) {
    for (let j = 0; j < i; j++) {
      const score = similarity(docs[i], docs[j]);
      if (score >= MIN_SIMILARITY) pairs.push({ i, j, score });
    }
  }
  pairs.sort((a, b) => b.score - a.score);

  const groups = docs.map((_, i) => [i]);
  for (const { i, j } of pairs) {
    const [a, b] = [groups[i], groups[j]];
    if (a === b) continue;
    const merged = [...a, ...b];
    if (!fitsOneEvent(merged.map((k) => docs[k].at))) continue;
    const total = a.reduce((sum, x) => sum + b.reduce((s, y) => s + similarity(docs[x], docs[y]), 0), 0);
    if (total / (a.length * b.length) < MIN_SIMILARITY) continue;
    for (const k of merged) groups[k] = merged;
  }
  return [...new Set(groups)].map((g) => g.map((k) => stories[k]));
}

export interface StoredStory extends EventInput {
  eventId: string | null;
}

/**
 * Decides the event of every story from the last 72 hours. Older stories keep the event
 * they have, and a group keeps its id as it grows while the whole event fits in 72 hours.
 * Pass stories from LOOKBACK_HOURS: a recent story may belong with one 72 hours older,
 * whose event may hold another 72 hours older still.
 */
export function assignEvents(stories: readonly StoredStory[], now: number): Array<{ id: string; event_id: string | null }> {
  const taken = new Set<string>();
  const isRecent = (s: EventInput) => now - Date.parse(s.publishedAt) <= MAX_SPAN_MS;
  const settledTimes = new Map<string, number[]>();
  for (const s of stories) {
    if (s.eventId && !isRecent(s)) settledTimes.set(s.eventId, [...(settledTimes.get(s.eventId) ?? []), Date.parse(s.publishedAt)]);
  }
  const byAge = (a: EventInput, b: EventInput) => Date.parse(a.publishedAt) - Date.parse(b.publishedAt);
  return groupEvents(stories).flatMap((group) => {
    const ordered = [...group].sort(byAge);
    let eventId: string | null = null;
    if (group.length > 1) {
      const candidates = [...ordered.flatMap((s) => s.eventId ?? []), ...ordered.map((s) => s.id)];
      const times = group.map((s) => Date.parse(s.publishedAt));
      eventId = candidates.find((id) => !taken.has(id) && fitsOneEvent([...times, ...(settledTimes.get(id) ?? [])])) ?? null;
      if (eventId) taken.add(eventId);
    }
    return ordered.filter(isRecent).map((s) => ({ id: s.id, event_id: eventId }));
  });
}
