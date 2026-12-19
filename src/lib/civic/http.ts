export const DEFAULT_TIMEOUT_MS = 8000;

// Keep a plain Product/Version User-Agent without an embedded URL; Akamai
// EdgeSuite WAF on webapi.legistar.com returns HTTP 403 for UAs containing URLs.
export const CIVIC_USER_AGENT = 'UnitingThePeople/1.0';

const ISO_DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Standard headers for outbound civic API requests. */
export function civicHeaders(extra?: Record<string, string>): Record<string, string> {
  return {
    'User-Agent': CIVIC_USER_AGENT,
    Accept: 'application/json',
    ...extra,
  };
}

/**
 * Normalizes a date string to YYYY-MM-DD and rejects future dates (> today)
 * or pre-1900 placeholders (kills dirty 2027-2030 Legistar dates).
 */
export function clampDateToToday(raw: string | null | undefined, now: Date = new Date()): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const day = raw.trim().slice(0, 10);
  if (!ISO_DAY_RE.test(day)) return null;
  if (Number.isNaN(Date.parse(`${day}T00:00:00Z`))) return null;
  const today = now.toISOString().slice(0, 10);
  if (day > today || day < '1900-01-01') return null;
  return day;
}

/** Combine an optional caller signal with a timeout signal. */
export function withTimeout(signal: AbortSignal | undefined, timeoutMs = DEFAULT_TIMEOUT_MS): AbortSignal {
  const t = AbortSignal.timeout(timeoutMs);
  return signal ? AbortSignal.any([signal, t]) : t;
}

/**
 * Runs async work over `items` with bounded concurrency and optional random jitter
 * between sequential items per worker. Preserves input order in results.
 */
export async function mapWithConcurrency<T, R>(
  items: readonly T[],
  concurrency: number,
  fn: (item: T, index: number) => Promise<R>,
  jitterMs = 0,
): Promise<R[]> {
  if (items.length === 0) return [];
  const limit = Math.max(1, Math.min(Math.floor(concurrency), items.length));
  const out = new Array<R>(items.length);
  let cursor = 0;

  async function worker() {
    while (true) {
      const idx = cursor++;
      if (idx >= items.length) return;
      if (jitterMs > 0 && idx >= limit) {
        const delay = Math.floor(Math.random() * jitterMs);
        if (delay > 0) await new Promise((r) => setTimeout(r, delay));
      }
      out[idx] = await fn(items[idx], idx);
    }
  }

  await Promise.all(Array.from({ length: limit }, () => worker()));
  return out;
}
