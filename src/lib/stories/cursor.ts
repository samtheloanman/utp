import { UUID_RE } from '@/lib/api/social';

export interface Cursor {
  /** Kept as the database's text: a JS Date would drop microseconds and skip rows. */
  at: string;
  id: string;
}

const TIMESTAMP_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?(Z|[+-]\d{2}:\d{2})$/;

export function encodeCursor({ at, id }: Cursor): string {
  return Buffer.from(`${at}|${id}`).toString('base64url');
}

export function decodeCursor(raw: string): Cursor | null {
  const [at = '', id = ''] = Buffer.from(raw, 'base64url').toString('utf8').split('|');
  return TIMESTAMP_RE.test(at) && !Number.isNaN(Date.parse(at)) && UUID_RE.test(id) ? { at, id } : null;
}

/** Splits rows fetched with one extra into a page and the cursor for the next one. */
export function takePage<T>(rows: T[], limit: number, cursorOf: (row: T) => Cursor) {
  const page = rows.slice(0, limit);
  return { page, nextCursor: rows.length > limit ? encodeCursor(cursorOf(page[page.length - 1])) : null };
}

/** Reads a page size, or null if it is not a whole number from 1 to max. */
export function parseLimit(raw: string | null, fallback: number, max: number): number | null {
  if (raw === null) return fallback;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 1 && n <= max ? n : null;
}
