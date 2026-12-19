import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import { isBillId, looksLikeBillNumber } from '@/lib/civic/storedBills';

export interface ActivityFilters {
  placeId?: string;
  level?: string;
  q?: string;
}

export interface ActivityBucket {
  /** YYYY-MM bucket key */
  key: string;
  /** Short human label e.g. "Nov" */
  label: string;
  count: number;
}

export interface LevelCount {
  level: 'federal' | 'state' | 'county' | 'municipal';
  label: string;
  count: number;
}

export interface LegislativeActivitySummary {
  total: number;
  monthly: ActivityBucket[];
  byLevel: LevelCount[];
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const LEVEL_META: ReadonlyArray<{ level: LevelCount['level']; label: string }> = [
  { level: 'federal', label: 'Federal' },
  { level: 'state', label: 'State' },
  { level: 'county', label: 'County' },
  { level: 'municipal', label: 'City' },
];

type BillActivityRow = {
  introduced_date: string | null;
  jurisdictions: { level?: string | null } | Array<{ level?: string | null }> | null;
};

/** Pure aggregator for bill rows into 12-month buckets + 4-level counts. */
export function aggregateBillActivity(
  rows: ReadonlyArray<BillActivityRow>,
  now: Date = new Date(),
  monthCount = 12,
): LegislativeActivitySummary {
  const todayIso = now.toISOString().slice(0, 10);
  const monthBuckets = new Map<string, ActivityBucket>();

  // Build ordered trailing month buckets ending in current month (UTC).
  const baseYear = now.getUTCFullYear();
  const baseMonth = now.getUTCMonth();
  for (let i = monthCount - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(baseYear, baseMonth - i, 1));
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    monthBuckets.set(key, { key, label: MONTHS[d.getUTCMonth()], count: 0 });
  }

  const levelCounts = new Map<LevelCount['level'], number>([
    ['federal', 0],
    ['state', 0],
    ['county', 0],
    ['municipal', 0],
  ]);

  let total = 0;
  for (const r of rows) {
    total++;
    const jur = Array.isArray(r.jurisdictions) ? r.jurisdictions[0] : r.jurisdictions;
    const rawLevel = jur?.level?.toLowerCase() ?? '';
    const mappedLevel: LevelCount['level'] | null =
      rawLevel === 'federal'
        ? 'federal'
        : rawLevel === 'state'
          ? 'state'
          : rawLevel === 'county'
            ? 'county'
            : rawLevel === 'municipal' || rawLevel === 'local'
              ? 'municipal'
              : null;
    if (mappedLevel) {
      levelCounts.set(mappedLevel, (levelCounts.get(mappedLevel) ?? 0) + 1);
    }

    if (r.introduced_date && r.introduced_date <= todayIso) {
      const monthKey = r.introduced_date.slice(0, 7);
      const bucket = monthBuckets.get(monthKey);
      if (bucket) bucket.count++;
    }
  }

  return {
    total,
    monthly: [...monthBuckets.values()],
    byLevel: LEVEL_META.map(({ level, label }) => ({
      level,
      label,
      count: levelCounts.get(level) ?? 0,
    })),
  };
}

/**
 * Computes 12-month activity + 4-level distribution directly from `public.bills`
 * using exact HEAD count queries (zero new tables, never truncated at 1,000 rows,
 * and dynamically scoped to active place/level/search filters).
 */
export async function getLegislativeActivity(
  db: SupabaseClient = supabase,
  now: Date = new Date(),
  filters?: ActivityFilters,
): Promise<LegislativeActivitySummary> {
  if (typeof db?.from !== 'function') {
    return aggregateBillActivity([], now);
  }
  if (db === supabase && !process.env.NEXT_PUBLIC_SUPABASE_URL) {
    return aggregateBillActivity([], now);
  }

  const todayIso = now.toISOString().slice(0, 10);
  const activeLevel = filters?.level?.toLowerCase();
  const placeId = filters?.placeId && isBillId(filters.placeId) ? filters.placeId : undefined;
  const rawQ = filters?.q?.trim() ?? '';

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const applyCommonFilters = (qBuilder: any, levelOverride?: LevelCount['level']) => {
    let q = qBuilder;
    if (placeId) q = q.eq('jurisdiction_id', placeId);
    const targetLevel = levelOverride ?? activeLevel;
    if (targetLevel) {
      if (targetLevel === 'municipal' && typeof q.in === 'function') {
        q = q.in('jurisdictions.level', ['municipal', 'local']);
      } else {
        q = q.eq('jurisdictions.level', targetLevel);
      }
    }
    if (rawQ) {
      if (isBillId(rawQ)) {
        q = q.eq('id', rawQ);
      } else if (looksLikeBillNumber(rawQ) && typeof q.ilike === 'function') {
        const safePattern = rawQ.replace(/[%_\\]/g, '');
        q = q.ilike('bill_number', `%${safePattern}%`);
      } else if (typeof q.textSearch === 'function') {
        q = q.textSearch('search_tsv', rawQ, { type: 'plain', config: 'english' });
      }
    }
    return q;
  };

  // Build ordered trailing 12-month buckets ending in current month (UTC).
  const baseYear = now.getUTCFullYear();
  const baseMonth = now.getUTCMonth();
  const monthRanges: Array<{ key: string; label: string; startIso: string; endIso: string }> = [];
  for (let i = 11; i >= 0; i--) {
    const start = new Date(Date.UTC(baseYear, baseMonth - i, 1));
    const nextStart = new Date(Date.UTC(baseYear, baseMonth - i + 1, 1));
    const key = `${start.getUTCFullYear()}-${String(start.getUTCMonth() + 1).padStart(2, '0')}`;
    monthRanges.push({
      key,
      label: MONTHS[start.getUTCMonth()],
      startIso: start.toISOString().slice(0, 10),
      endIso: nextStart.toISOString().slice(0, 10),
    });
  }

  try {
    const [levelResults, monthResults] = await Promise.all([
      Promise.all(
        LEVEL_META.map(async ({ level, label }) => {
          if (activeLevel && activeLevel !== level) {
            return { level, label, count: 0 };
          }
          const q = applyCommonFilters(
            db.from('bills').select('id,jurisdictions!inner(level)', { count: 'exact', head: true }),
            level,
          ).or(`introduced_date.is.null,introduced_date.lte.${todayIso}`);
          const { count, error } = await q;
          return { level, label, count: error || typeof count !== 'number' ? 0 : count };
        }),
      ),
      Promise.all(
        monthRanges.map(async ({ key, label, startIso, endIso }) => {
          const selectCols = activeLevel ? 'id,jurisdictions!inner(level)' : 'id';
          const q = applyCommonFilters(
            db.from('bills').select(selectCols, { count: 'exact', head: true }),
          )
            .gte('introduced_date', startIso)
            .lt('introduced_date', endIso)
            .lte('introduced_date', todayIso);
          const { count, error } = await q;
          return { key, label, count: error || typeof count !== 'number' ? 0 : count };
        }),
      ),
    ]);

    const total = levelResults.reduce((sum, l) => sum + l.count, 0);
    return {
      total,
      monthly: monthResults,
      byLevel: levelResults,
    };
  } catch {
    return aggregateBillActivity([], now);
  }
}
