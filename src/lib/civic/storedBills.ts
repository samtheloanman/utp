import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';

export interface StoredBill {
  id: string;
  number: string;
  title: string;
  status: string | null;
  sourceUrl: string;
  updatedAt: string | null;
  place: string | null;
  level?: string | null;
  introducedDate?: string | null;
  lastActionDate?: string | null;
  lastActionText?: string | null;
  chamber?: string | null;
  summaryOfficial?: string | null;
}

export interface StoredBillAction {
  id: string;
  billId: string;
  actionDate: string;
  actionText: string;
  actionType: string | null;
  chamber: string | null;
}

export interface Tally {
  for: number;
  against: number;
  unsure: number;
  total: number;
}

export interface BillListFilters {
  level?: string;
  q?: string;
  includeProcedural?: boolean;
}

const PROCEDURAL_TITLE_RE =
  /^(?:call to order|roll call|land acknowledgm?ent|pledge of allegiance|invocation|adjournment|approval of (?:the )?(?:meeting )?minutes|minutes of (?:the )?|recording for the entire meeting|public comment(?: period)?|general public comment|announcements?|ceremonial(?: items?)?)\b/i;

export function isProceduralBillTitle(title: string): boolean {
  return PROCEDURAL_TITLE_RE.test(title.trim());
}

const VALID_LEVELS = new Set(['federal', 'state', 'county', 'municipal']);
const COLUMNS = 'id,bill_number,title,status,source_url,updated_at,introduced_date,last_action_date,last_action_text,chamber,summary_official,jurisdictions(name,level)';
const COLUMNS_INNER = 'id,bill_number,title,status,source_url,updated_at,introduced_date,last_action_date,last_action_text,chamber,summary_official,jurisdictions!inner(name,level)';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const BILL_NUMBER_RE = /^(?:[A-Za-z]{1,6}(?:\.[A-Za-z]{1,4})*[\s.\-]{0,2}\d+[A-Za-z0-9.\-]*|\d{2,4}[\-\/]\d+[A-Za-z0-9.\-]*|\d{3,})$/;

type Row = {
  id: string;
  bill_number: string;
  title: string;
  status: string | null;
  source_url: string;
  updated_at: string | null;
  introduced_date?: string | null;
  last_action_date?: string | null;
  last_action_text?: string | null;
  chamber?: string | null;
  summary_official?: string | null;
  jurisdictions: { name: string; level?: string | null } | Array<{ name: string; level?: string | null }> | null;
};

function toBill(r: Row): StoredBill {
  const j = Array.isArray(r.jurisdictions) ? r.jurisdictions[0] : r.jurisdictions;
  const bill: StoredBill = {
    id: r.id,
    number: r.bill_number,
    title: r.title,
    status: r.status,
    sourceUrl: r.source_url,
    updatedAt: r.updated_at,
    place: j?.name ?? null,
  };
  if (j?.level !== undefined) bill.level = j.level;
  if (r.introduced_date !== undefined) bill.introducedDate = r.introduced_date;
  if (r.last_action_date !== undefined) bill.lastActionDate = r.last_action_date;
  if (r.last_action_text !== undefined) bill.lastActionText = r.last_action_text;
  if (r.chamber !== undefined) bill.chamber = r.chamber;
  if (r.summary_official !== undefined) bill.summaryOfficial = r.summary_official;
  return bill;
}

export const isBillId = (id: string): boolean => UUID_RE.test(id);

export const looksLikeBillNumber = (q: string): boolean => BILL_NUMBER_RE.test(q.trim());

export interface Place {
  id: string;
  name: string;
  level?: string | null;
}

/** A failed read renders as an empty list, so it is logged to stay visible. */
function readFailed(what: string, error: { code?: string } | null): void {
  if (error) console.error(`${what} read failed`, { code: error.code });
}

/**
 * Stored bills, newest introduced first, optionally filtered by place (UUID),
 * government level (federal/state/county/municipal), or search query (exact
 * bill-ID lookup or Postgres FTS on search_tsv).
 * Every ingest stamps updated_at, so it cannot order bills.
 * Empty on any read failure.
 */
export async function listStoredBills(
  limit = 50,
  db: SupabaseClient = supabase,
  placeId?: string,
  filters?: BillListFilters,
): Promise<StoredBill[]> {
  if (typeof db?.from !== 'function') return [];
  const level = filters?.level?.toLowerCase();
  const useLevelFilter = Boolean(level && VALID_LEVELS.has(level));
  const rawQ = filters?.q?.trim() ?? '';

  let query = db.from('bills').select(useLevelFilter ? COLUMNS_INNER : COLUMNS);
  if (placeId && isBillId(placeId)) query = query.eq('jurisdiction_id', placeId);
  if (useLevelFilter && level) {
    if (level === 'municipal' && typeof query.in === 'function') {
      query = query.in('jurisdictions.level', ['municipal', 'local']);
    } else {
      query = query.eq('jurisdictions.level', level);
    }
  }

  if (rawQ) {
    if (isBillId(rawQ)) {
      query = query.eq('id', rawQ);
    } else if (looksLikeBillNumber(rawQ) && typeof query.ilike === 'function') {
      const safePattern = rawQ.replace(/[%_\\]/g, '');
      query = query.ilike('bill_number', `%${safePattern}%`);
    } else if (typeof query.textSearch === 'function') {
      query = query.textSearch('search_tsv', rawQ, { type: 'plain', config: 'english' });
    }
  }

  const fetchLimit = filters?.includeProcedural ? limit : Math.min(limit * 4, 200);
  const { data, error } = await query
    .order('introduced_date', { ascending: false, nullsFirst: false })
    .order('updated_at', { ascending: false })
    .limit(fetchLimit);
  if (error || !data) {
    readFailed('bills', error);
    return [];
  }
  const bills = (data as unknown as Row[]).map(toBill);
  return filters?.includeProcedural ? bills : bills.filter((b) => !isProceduralBillTitle(b.title)).slice(0, limit);
}

/** Every stored jurisdiction, by name. */
export async function listPlaces(db: SupabaseClient = supabase): Promise<Place[]> {
  if (typeof db?.from !== 'function') return [];
  const { data, error } = await db.from('jurisdictions').select('id,name,level').order('name');
  if (error || !data) {
    readFailed('jurisdictions', error);
    return [];
  }
  return data as Place[];
}

export async function getStoredBill(id: string, db: SupabaseClient = supabase): Promise<StoredBill | null> {
  if (!isBillId(id) || typeof db?.from !== 'function') return null;
  const { data, error } = await db.from('bills').select(COLUMNS).eq('id', id).maybeSingle();
  if (error || !data) return null;
  return toBill(data as unknown as Row);
}

/** Confirmed legislative actions for a bill, newest first. */
export async function getBillActions(billId: string, db: SupabaseClient = supabase): Promise<StoredBillAction[]> {
  if (!isBillId(billId) || typeof db?.from !== 'function') return [];
  const { data, error } = await db
    .from('bill_actions')
    .select('id,bill_id,action_date,action_text,action_type,chamber')
    .eq('bill_id', billId)
    .order('action_date', { ascending: false })
    .limit(50);
  if (error || !Array.isArray(data)) {
    readFailed('bill_actions', error);
    return [];
  }
  return (data as Array<{
    id: string;
    bill_id: string;
    action_date: string;
    action_text: string;
    action_type: string | null;
    chamber: string | null;
  }>).map((r) => ({
    id: r.id,
    billId: r.bill_id,
    actionDate: r.action_date,
    actionText: r.action_text,
    actionType: r.action_type,
    chamber: r.chamber,
  }));
}

/** Returns the earliest confirmed upcoming/scheduled action (date >= today), or null. */
export function getNextScheduledAction(
  actions: readonly StoredBillAction[],
  now: Date = new Date(),
): StoredBillAction | null {
  const todayIso = now.toISOString().slice(0, 10);
  const upcoming = actions
    .filter((a) => a.actionDate >= todayIso && (a.actionType === 'scheduled' || a.actionDate > todayIso))
    .sort((a, b) => a.actionDate.localeCompare(b.actionDate));
  return upcoming[0] ?? null;
}

export async function getTally(id: string, db: SupabaseClient = supabase): Promise<Tally> {
  if (typeof db?.from !== 'function') return { for: 0, against: 0, unsure: 0, total: 0 };
  const { data } = await db
    .from('civic_proposals')
    .select('civic_proposal_options(option_key,vote_count)')
    .eq('kind', 'bill_sentiment')
    .eq('bill_id', id)
    .maybeSingle();
  const options = (data as { civic_proposal_options?: Array<{ option_key: string; vote_count: number }> } | null)?.civic_proposal_options ?? [];
  const count = (key: string) => options.find((o) => o.option_key === key)?.vote_count ?? 0;
  const tally = { for: count('for'), against: count('against'), unsure: count('unsure') };
  return { ...tally, total: tally.for + tally.against + tally.unsure };
}

/** Whole-number shares; all zero when nobody has voted. */
export function tallyPercent(t: Tally): { for: number; against: number; unsure: number } {
  if (t.total <= 0) return { for: 0, against: 0, unsure: 0 };
  const pct = (n: number) => Math.round((n / t.total) * 100);
  return { for: pct(t.for), against: pct(t.against), unsure: pct(t.unsure) };
}
