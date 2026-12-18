import type { SupabaseClient } from '@supabase/supabase-js';
import { clampDateToToday } from './http';
import type { CivicBill, SourceResult } from './types';
import type { LegistarJurisdiction } from './legistar';

export interface IngestTarget {
  sourceSlug: string;
  jurisdiction: {
    code: string;
    name: string;
    type: 'federal' | 'state' | 'local' | 'international';
    level: 'federal' | 'state' | 'county' | 'municipal' | 'local' | 'international';
    country: string;
    ocdId: string | null;
  };
}

export type IngestOutcome = { ok: true; stored: number; actionsStored?: number } | { ok: false; error: string };

const TITLE_MAX = 200;

/** Some sources put a whole agenda item in the title; keep its first line as the title. */
export function shortTitle(full: string): string {
  const first = (full.split('\n').find((l) => l.trim()) ?? '').trim() || 'Untitled';
  return first.length > TITLE_MAX ? first.slice(0, TITLE_MAX - 1).trimEnd() + '…' : first;
}

export function legistarTarget(j: LegistarJurisdiction): IngestTarget {
  return {
    sourceSlug: `legistar-${j.client}`,
    jurisdiction: {
      code: j.ocdId,
      name: j.name,
      type: 'local',
      level: j.ocdId.includes('/county:') ? 'county' : 'municipal',
      country: 'US',
      ocdId: j.ocdId,
    },
  };
}

export function congressTarget(): IngestTarget {
  return {
    sourceSlug: 'congress-gov',
    jurisdiction: {
      code: 'US',
      name: 'United States',
      type: 'federal',
      level: 'federal',
      country: 'US',
      ocdId: 'ocd-division/country:us',
    },
  };
}

export function openStatesCaTarget(): IngestTarget {
  return {
    sourceSlug: 'openstates-ca',
    jurisdiction: {
      code: 'US-CA',
      name: 'California',
      type: 'state',
      level: 'state',
      country: 'US',
      ocdId: 'ocd-division/country:us/state:ca',
    },
  };
}

/** Marks a known frozen/archived source stale in data_sources without mutating bill UUIDs. */
export async function markSourceStale(db: SupabaseClient, slug: string, reason: string): Promise<void> {
  await db
    .from('data_sources')
    .update({
      adapter_status: 'stale',
      last_attempt_at: new Date().toISOString(),
      last_error: reason,
    })
    .eq('slug', slug);
}

/** Marks the source stale and logs a failure event, so a failed run stays visible. */
async function recordFailure(db: SupabaseClient, slug: string, error: string): Promise<void> {
  const upd = await db
    .from('data_sources')
    .update({ last_attempt_at: new Date().toISOString(), last_error: error, adapter_status: 'stale' })
    .eq('slug', slug)
    .select('id');
  const sourceId = (upd.data as Array<{ id: string }> | null)?.[0]?.id ?? null;
  await db.from('ingest_failures').insert({ source_id: sourceId, error: `${slug}: ${error}` });
}

/**
 * Stores one adapter result: jurisdiction, data source, bills, then one
 * version row per new record hash, then deduplicated bill_actions rows.
 * Bills are written only from a live result, so a failed fetch never overwrites
 * stored records. The source is marked live only after everything is stored;
 * any failure is recorded instead.
 * The source title is never stored as an official summary.
 * Needs a client that may write these tables (service role).
 */
export async function ingestBills(
  db: SupabaseClient,
  target: IngestTarget,
  result: SourceResult<CivicBill>,
): Promise<IngestOutcome> {
  const fail = async (error: string): Promise<IngestOutcome> => {
    await recordFailure(db, target.sourceSlug, error);
    return { ok: false, error };
  };
  if (result.status !== 'live') {
    await recordFailure(db, target.sourceSlug, result.error ?? result.status);
    return { ok: false, error: `source ${result.status}` };
  }
  const j = target.jurisdiction;
  const refNow = result.fetchedAt ? new Date(result.fetchedAt) : new Date();

  const jur = await db
    .from('jurisdictions')
    .upsert(
      { code: j.code, name: j.name, type: j.type, level: j.level, country: j.country, ocd_id: j.ocdId },
      { onConflict: 'code' },
    )
    .select('id')
    .single();
  if (jur.error || !jur.data) return fail('jurisdiction upsert failed');

  const src = await db
    .from('data_sources')
    .upsert(
      {
        slug: target.sourceSlug,
        name: result.source.name,
        type: 'api',
        base_url: result.source.url,
        jurisdiction_id: jur.data.id,
        last_attempt_at: result.fetchedAt,
      },
      { onConflict: 'slug' },
    )
    .select('id')
    .single();
  if (src.error || !src.data) return fail('data source upsert failed');

  let actionsStored = 0;

  if (result.items.length > 0) {
    const rows = result.items.map((b) => {
      const clampedIntro = clampDateToToday(b.introducedDate, refNow);
      const clampedLastAction = clampDateToToday(b.lastActionDate ?? b.passedDate ?? null, refNow);
      return {
        source_id: src.data.id,
        jurisdiction_id: jur.data.id,
        external_id: b.externalId,
        bill_number: b.number || b.externalId,
        title: shortTitle(b.title),
        source_title: shortTitle(b.title) === b.title.trim() ? null : b.title.trim(),
        status: b.status,
        introduced_date: clampedIntro,
        ...(clampedLastAction ? { last_action_date: clampedLastAction } : {}),
        ...(b.lastActionText ? { last_action_text: b.lastActionText } : {}),
        ...(b.chamber ? { chamber: b.chamber } : {}),
        source_url: b.sourceUrl,
        updated_at: result.fetchedAt,
      };
    });
    const up = await db.from('bills').upsert(rows, { onConflict: 'source_id,external_id' }).select('id,external_id');
    if (up.error || !up.data) return fail('bill upsert failed');

    const billIdByExternal = new Map(
      (up.data as Array<{ id: string; external_id: string }>).map((b) => [b.external_id, b.id]),
    );
    const hashes = new Map(result.items.map((b) => [b.externalId, b.recordHash]));
    const versions = (up.data as Array<{ id: string; external_id: string }>).map((b) => ({
      bill_id: b.id,
      record_hash: hashes.get(b.external_id),
      fetched_at: result.fetchedAt,
    }));
    const ver = await db.from('bill_versions').upsert(versions, { onConflict: 'bill_id,record_hash', ignoreDuplicates: true });
    if (ver.error) return fail('bill version upsert failed');

    // Persist deduplicated legislative actions into existing public.bill_actions.
    const candidateActions: Array<{
      bill_id: string;
      action_date: string;
      action_text: string;
      action_type: string | null;
      chamber: string | null;
    }> = [];
    const seenInBatch = new Set<string>();
    for (const item of result.items) {
      const billId = billIdByExternal.get(item.externalId);
      if (!billId || !item.actions?.length) continue;
      for (const a of item.actions) {
        if (!a.actionDate || !a.actionText?.trim()) continue;
        const text = a.actionText.trim();
        const key = `${billId}|${a.actionDate}|${text}`;
        if (seenInBatch.has(key)) continue;
        seenInBatch.add(key);
        candidateActions.push({
          bill_id: billId,
          action_date: a.actionDate,
          action_text: text,
          action_type: a.actionType ?? null,
          chamber: a.chamber ?? null,
        });
      }
    }

    const allBatchBillIds = [...new Set(billIdByExternal.values())];
    if (allBatchBillIds.length > 0) {
      const todayIso = refNow.toISOString().slice(0, 10);
      const existingKeys = new Set<string>();
      const incomingScheduledKeys = new Set(
        candidateActions
          .filter((a) => a.action_type === 'scheduled')
          .map((a) => `${a.bill_id}|${a.action_date}|${a.action_text}`),
      );
      const staleScheduledIds: string[] = [];

      const actionsTable = db.from('bill_actions');
      if (typeof actionsTable.select === 'function') {
        const existing = await actionsTable
          .select('id,bill_id,action_date,action_text,action_type')
          .in('bill_id', allBatchBillIds);
        if (!existing.error && Array.isArray(existing.data)) {
          for (const row of existing.data as Array<{
            id?: string;
            bill_id: string;
            action_date: string;
            action_text: string;
            action_type?: string | null;
          }>) {
            const key = `${row.bill_id}|${row.action_date}|${row.action_text}`;
            existingKeys.add(key);
            if (
              row.id &&
              row.action_type === 'scheduled' &&
              row.action_date >= todayIso &&
              !incomingScheduledKeys.has(key)
            ) {
              staleScheduledIds.push(row.id);
            }
          }
        }
      }

      // Reconcile canceled/postponed upcoming scheduled actions so stale agenda dates
      // cannot remain eligible for "Next confirmed event".
      if (staleScheduledIds.length > 0 && typeof actionsTable.delete === 'function') {
        const del = await db.from('bill_actions').delete().in('id', staleScheduledIds);
        if (del.error) return fail('bill actions reconcile failed');
      }

      const toInsert = candidateActions.filter(
        (a) => !existingKeys.has(`${a.bill_id}|${a.action_date}|${a.action_text}`),
      );
      if (toInsert.length > 0) {
        const ins = await db.from('bill_actions').insert(toInsert);
        if (ins.error) return fail('bill actions insert failed');
        actionsStored = toInsert.length;
      }
    }
  }

  await db
    .from('data_sources')
    .update({ adapter_status: 'live', last_successful_fetch: result.fetchedAt, last_error: null })
    .eq('id', src.data.id);
  return actionsStored > 0 ? { ok: true, stored: result.items.length, actionsStored } : { ok: true, stored: result.items.length };
}
