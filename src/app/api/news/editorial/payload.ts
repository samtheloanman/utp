import { safeHref, type ArticleSolutionSummary, type CitedArticleSource } from '@/lib/news/syndication';

export const MAX_PAYLOAD_CHARS = 200_000;
const MAX_ITEMS = 50;
const MAX_TEXT = 4_000;
const MAX_JSON_CHARS = 40_000;

type Parser<T> = (value: unknown) => T | null;

/** Parses an optional list. Missing gives []; a wrong type, too many items or any bad item gives null. */
export function parseList<T>(raw: unknown, parseItem: Parser<T>): T[] | null {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw) || raw.length > MAX_ITEMS) return null;
  const out: T[] = [];
  for (const entry of raw) {
    const item = parseItem(entry);
    if (item === null) return null;
    out.push(item);
  }
  return out;
}

export const parseText: Parser<string> = (v) => (typeof v === 'string' && v.length <= MAX_TEXT ? v : null);

/** Accepts a plain object whose JSON is small. Missing gives {}. */
export const parseObject: Parser<Record<string, unknown>> = (v) => {
  if (v === undefined || v === null) return {};
  if (typeof v !== 'object' || Array.isArray(v) || JSON.stringify(v).length > MAX_JSON_CHARS) return null;
  return v as Record<string, unknown>;
};

export const parseSource: Parser<CitedArticleSource> = (v) => {
  const rec = parseObject(v);
  const name = parseText(rec?.name);
  const url = typeof rec?.url === 'string' ? safeHref(rec.url) : null;
  if (!name || !url) return null;
  return { name, url, ...(typeof rec?.lens === 'string' ? { lens: rec.lens.slice(0, 60) } : {}) };
};

export const parseSolution: Parser<ArticleSolutionSummary> = (v) => {
  const rec = parseObject(v);
  const title = parseText(rec?.title);
  const mechanism = parseText(rec?.mechanism);
  return title && mechanism ? { title, mechanism } : null;
};
