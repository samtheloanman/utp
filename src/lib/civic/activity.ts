import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';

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
 * Reads recent bill rows directly from existing `public.bills` (zero new tables)
 * and computes 12-month activity + 4-level distribution for SSR SVG charts.
 * Returns empty summary gracefully when DB is unconfigured or errors.
 */
export async function getLegislativeActivity(
  db: SupabaseClient = supabase,
  now: Date = new Date(),
): Promise<LegislativeActivitySummary> {
  if (typeof db?.from !== 'function') {
    return aggregateBillActivity([], now);
  }
  if (db === supabase && !process.env.NEXT_PUBLIC_SUPABASE_URL) {
    return aggregateBillActivity([], now);
  }
  const todayIso = now.toISOString().slice(0, 10);
  const { data, error } = await db
    .from('bills')
    .select('introduced_date,jurisdictions(level)')
    .or(`introduced_date.is.null,introduced_date.lte.${todayIso}`)
    .order('introduced_date', { ascending: false, nullsFirst: false })
    .limit(1000);
  if (error || !Array.isArray(data)) {
    return aggregateBillActivity([], now);
  }
  return aggregateBillActivity(data as unknown as BillActivityRow[], now);
}
