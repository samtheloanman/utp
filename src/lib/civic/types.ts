export type SourceStatus = 'live' | 'stale' | 'unavailable' | 'not_integrated';

export type JurisdictionLevel = 'federal' | 'state' | 'county' | 'municipal' | 'local' | 'international';

export interface CivicBillAction {
  actionDate: string;
  actionText: string;
  actionType?: string | null;
  chamber?: string | null;
}

export interface CivicBill {
  externalId: string;
  jurisdictionCode: string;
  number: string;
  title: string;
  status: string;
  introducedDate: string | null;
  sourceUrl: string;
  /** Identifies the fetched record state; NOT a bill-text version hash. */
  recordHash: string;
  /** Substantive legislation type (e.g. Ordinance, Resolution, Bill). */
  matterType?: string | null;
  /** Confirmed passage date (YYYY-MM-DD, clamped <= today) if passed. */
  passedDate?: string | null;
  /** Most recent confirmed action date (YYYY-MM-DD, clamped <= today). */
  lastActionDate?: string | null;
  /** Most recent confirmed action text. */
  lastActionText?: string | null;
  chamber?: string | null;
  /** Confirmed legislative actions to persist into public.bill_actions. */
  actions?: CivicBillAction[];
}

export interface SourceResult<T> {
  status: SourceStatus;
  items: T[];
  fetchedAt: string | null;
  source: { name: string; url: string };
  error?: string;
}

export interface SourceAdapter {
  id: string;
  jurisdictionCode: string;
  fetchBills(o: { limit: number; signal?: AbortSignal }): Promise<SourceResult<CivicBill>>;
}
