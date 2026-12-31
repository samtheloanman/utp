import { createHmac, randomBytes } from 'node:crypto';
import { isIP } from 'node:net';

export const ANONYMOUS_OPINION_LABEL = 'Anonymous opinion (non-binding, unrewarded)';

const BALLOT_KEY_RE = /^[a-zA-Z0-9][a-zA-Z0-9:_-]{0,127}$/;
const CHOICE_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/;
const SALT_HEX_RE = /^[0-9a-f]{64}$/;
const IPV4_WITH_PORT_RE = /^(\d{1,3}(?:\.\d{1,3}){3}):\d{1,5}$/;
const BRACKETED_IPV6_RE = /^\[([^\]]+)\](?::\d{1,5})?$/;

const ALLOWED_VOTE_FIELDS = new Set(['ballotKey', 'choice']);
const DEFAULT_RATE_WINDOW_MS = 60_000;
const DEFAULT_RATE_MAX = 10;
const MAX_TRACKED_KEYS = 10_000;

export type ParsedAnonymousVoteInput =
  | { ok: true; ballotKey: string; choice: string }
  | { ok: false; message: string };

export interface VoterHashParams {
  normalizedIp: string;
  perBallotSalt: string;
  serverPepper: string;
}

export interface RateLimitOptions {
  maxRequests?: number;
  windowMs?: number;
  nowMs?: number;
}

export type RateLimitDecision =
  | { allowed: true }
  | { allowed: false; retryAfterSeconds: number };

const rateWindows = new Map<string, number[]>();

export function resetAnonymousRateLimitForTests(): void {
  rateWindows.clear();
}

function expandIpv6(ip: string): string | null {
  let working = ip.toLowerCase();
  const lastColon = working.lastIndexOf(':');
  const tail = lastColon >= 0 ? working.slice(lastColon + 1) : '';
  if (tail.includes('.')) {
    if (isIP(tail) !== 4) return null;
    const octets = tail.split('.').map((part) => Number(part));
    const hi = ((octets[0] << 8) | octets[1]).toString(16);
    const lo = ((octets[2] << 8) | octets[3]).toString(16);
    working = `${working.slice(0, lastColon)}:${hi}:${lo}`;
  }

  const halves = working.split('::');
  if (halves.length > 2) return null;
  const left = halves[0] ? halves[0].split(':') : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  const missing = 8 - (left.length + right.length);
  if ((halves.length === 1 && missing !== 0) || missing < 0) return null;

  const groups = [...left, ...Array<string>(missing).fill('0'), ...right];
  if (groups.length !== 8) return null;
  const padded = groups.map((g) => g.padStart(4, '0'));

  // Unwrap IPv4-mapped IPv6 (::ffff:a.b.c.d) to canonical dotted IPv4.
  const isV4Mapped =
    padded[0] === '0000' &&
    padded[1] === '0000' &&
    padded[2] === '0000' &&
    padded[3] === '0000' &&
    padded[4] === '0000' &&
    padded[5] === 'ffff';
  if (isV4Mapped) {
    const hi = parseInt(padded[6], 16);
    const lo = parseInt(padded[7], 16);
    return `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
  }
  return padded.join(':');
}

/** Normalize an IPv4 or IPv6 address into canonical form, or return null if invalid. */
export function normalizeIpAddress(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let candidate = raw.trim();
  if (!candidate || candidate.toLowerCase() === 'unknown') return null;

  const bracketed = BRACKETED_IPV6_RE.exec(candidate);
  if (bracketed) {
    candidate = bracketed[1];
  } else {
    const v4Port = IPV4_WITH_PORT_RE.exec(candidate);
    if (v4Port) candidate = v4Port[1];
  }

  // Strip IPv6 zone index (e.g. %eth0) if present.
  const zoneIdx = candidate.indexOf('%');
  if (zoneIdx >= 0) candidate = candidate.slice(0, zoneIdx);

  const family = isIP(candidate);
  if (family === 4) return candidate;
  if (family === 6) return expandIpv6(candidate);
  return null;
}

/**
 * Extract and normalize the caller IP. Vercel sets these two headers itself and
 * discards what the client sent. Other headers, such as cf-connecting-ip, can be forged.
 */
export function extractClientIp(headers: Headers): string | null {
  const candidates: Array<string | null> = [
    headers.get('x-forwarded-for')?.split(',')[0] ?? null,
    headers.get('x-real-ip'),
  ];
  for (const raw of candidates) {
    const normalized = normalizeIpAddress(raw);
    if (normalized) return normalized;
  }
  return null;
}

/** Generate a cryptographically secure 256-bit per-ballot salt (64 lowercase hex chars). */
export function generateBallotSalt(): string {
  return randomBytes(32).toString('hex');
}

/**
 * Compute keyed HMAC-SHA256 voter commitment:
 *   HMAC-SHA256(key = serverPepper || ':' || perBallotSalt, message = normalizedIp)
 */
export function computeAnonymousVoterHash(params: VoterHashParams): string {
  const { normalizedIp, perBallotSalt, serverPepper } = params;
  if (!serverPepper || serverPepper.trim().length < 16) {
    throw new Error('Anonymous vote pepper is not configured');
  }
  if (!SALT_HEX_RE.test(perBallotSalt)) {
    throw new Error('Per-ballot salt must be a 64-character lowercase hex string');
  }
  const canonicalIp = normalizeIpAddress(normalizedIp);
  if (!canonicalIp) {
    throw new Error('Invalid client IP address');
  }
  const key = Buffer.concat([
    Buffer.from(serverPepper, 'utf8'),
    Buffer.from(':', 'utf8'),
    Buffer.from(perBallotSalt, 'utf8'),
  ]);
  return createHmac('sha256', key).update(canonicalIp, 'utf8').digest('hex');
}

export function parseAnonymousBallotKey(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return BALLOT_KEY_RE.test(trimmed) ? trimmed : null;
}

/** Strictly validate POST body `{ ballotKey, choice }` and reject unknown or empty fields. */
export function parseAnonymousVoteInput(body: unknown): ParsedAnonymousVoteInput {
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    return { ok: false, message: 'Request body must be a JSON object' };
  }
  const record = body as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    if (!ALLOWED_VOTE_FIELDS.has(key)) {
      return { ok: false, message: `Unknown field: ${key}` };
    }
  }
  const ballotKey = parseAnonymousBallotKey(record.ballotKey);
  if (!ballotKey) {
    return { ok: false, message: 'ballotKey must be 1-128 URL-safe characters' };
  }
  const rawChoice = typeof record.choice === 'string' ? record.choice.trim().toLowerCase() : '';
  if (!CHOICE_RE.test(rawChoice)) {
    return { ok: false, message: 'choice must be a valid option key' };
  }
  return { ok: true, ballotKey, choice: rawChoice };
}

/**
 * Sliding-window rate limiter keyed by HMAC(serverPepper, 'ratelimit:' || normalizedIp).
 * Never retains raw IPs in memory.
 */
export function checkAnonymousRateLimit(
  normalizedIp: string,
  serverPepper: string,
  options: RateLimitOptions = {},
): RateLimitDecision {
  const maxRequests = options.maxRequests ?? DEFAULT_RATE_MAX;
  const windowMs = options.windowMs ?? DEFAULT_RATE_WINDOW_MS;
  const nowMs = options.nowMs ?? Date.now();
  const cutoff = nowMs - windowMs;

  const bucketKey = createHmac('sha256', serverPepper).update(`ratelimit:${normalizedIp}`, 'utf8').digest('hex');
  const existing = (rateWindows.get(bucketKey) ?? []).filter((ts) => ts > cutoff);

  if (existing.length >= maxRequests) {
    const oldest = existing[0] ?? nowMs;
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - nowMs) / 1000));
    rateWindows.set(bucketKey, existing);
    return { allowed: false, retryAfterSeconds };
  }

  existing.push(nowMs);
  if (rateWindows.size >= MAX_TRACKED_KEYS && !rateWindows.has(bucketKey)) {
    const oldestKey = rateWindows.keys().next().value;
    if (oldestKey !== undefined) rateWindows.delete(oldestKey);
  }
  rateWindows.set(bucketKey, existing);
  return { allowed: true };
}
