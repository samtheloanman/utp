/**
 * A vote a signed-out visitor tried to cast. It is kept in sessionStorage so it
 * survives the OAuth round trip in the same tab, then is cast once after sign-in.
 */
export type Cohort = 'global' | 'in_country' | 'displaced_diaspora';

export interface PendingVote {
  ballotId: string;
  optionId: string;
  cohort: Cohort;
}

const KEY = 'utp:pendingVote';
const MAX_AGE_MS = 15 * 60 * 1000;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const COHORTS: readonly string[] = ['global', 'in_country', 'displaced_diaspora'];

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

export function savePendingVote(vote: PendingVote, now: number = Date.now()): void {
  try {
    storage()?.setItem(KEY, JSON.stringify({ ...vote, savedAt: now }));
  } catch {
    // Storage can be full or blocked; the visitor can simply vote again after sign-in.
  }
}

/** Returns the saved vote and removes it, so it can only be cast once. */
export function takePendingVote(now: number = Date.now()): PendingVote | null {
  const store = storage();
  if (!store) return null;
  let raw: string | null = null;
  try {
    raw = store.getItem(KEY);
    store.removeItem(KEY);
  } catch {
    return null;
  }
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Record<string, unknown>;
    if (
      typeof v.ballotId !== 'string' || !UUID_RE.test(v.ballotId) ||
      typeof v.optionId !== 'string' || !UUID_RE.test(v.optionId) ||
      typeof v.cohort !== 'string' || !COHORTS.includes(v.cohort) ||
      typeof v.savedAt !== 'number' || now - v.savedAt > MAX_AGE_MS || now < v.savedAt
    ) {
      return null;
    }
    return { ballotId: v.ballotId, optionId: v.optionId, cohort: v.cohort as Cohort };
  } catch {
    return null;
  }
}
