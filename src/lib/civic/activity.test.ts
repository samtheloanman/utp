import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/supabase', () => ({ supabase: {} }));
import { getLegislativeActivity } from './activity';

function recordingCountDb(countFn: (calls: Array<[string, ...unknown[]]>) => number) {
  const allQueries: Array<Array<[string, ...unknown[]]>> = [];
  const db = {
    from: (table: string) => {
      const calls: Array<[string, ...unknown[]]> = [['from', table]];
      allQueries.push(calls);
      const chain: Record<string, unknown> = {
        then: (resolve: (v: unknown) => unknown) =>
          Promise.resolve({ count: countFn(calls), error: null }).then(resolve),
      };
      for (const m of ['select', 'eq', 'in', 'or', 'gte', 'lt', 'lte', 'ilike', 'textSearch']) {
        chain[m] = (...a: unknown[]) => {
          calls.push([m, ...a]);
          return chain;
        };
      }
      return chain;
    },
  } as never;
  return { db, allQueries };
}

describe('getLegislativeActivity', () => {
  const NOW = new Date('2026-12-19T00:00:00Z');

  it('uses exact HEAD count queries for all 4 levels and 12 trailing months without a 1,000-row cap', async () => {
    const { db, allQueries } = recordingCountDb((calls) => {
      const levelEq = calls.find((c) => c[0] === 'eq' && c[1] === 'jurisdictions.level');
      if (levelEq?.[2] === 'federal') return 4200;
      if (levelEq?.[2] === 'state') return 2500;
      if (levelEq?.[2] === 'county') return 150;
      if (calls.some((c) => c[0] === 'in' && c[1] === 'jurisdictions.level')) return 800;
      const gte = calls.find((c) => c[0] === 'gte' && c[1] === 'introduced_date');
      if (gte?.[2] === '2026-12-01') return 312;
      return 10;
    });

    const summary = await getLegislativeActivity(db, NOW);
    expect(summary.total).toBe(4200 + 2500 + 150 + 800);
    expect(summary.byLevel.find((l) => l.level === 'federal')?.count).toBe(4200);
    expect(summary.monthly).toHaveLength(12);
    expect(summary.monthly[11]).toEqual({ key: '2026-12', label: 'Dec', count: 312 });
    expect(allQueries.every((q) => q.some((c) => c[0] === 'select' && (c[2] as { head?: boolean })?.head === true))).toBe(true);
  });

  it('scopes level and monthly queries to active level, placeId, and search query filters', async () => {
    const PLACE_ID = '3f2b6c1e-8a4d-4c2b-9e1f-0a1b2c3d4e5f';
    const { db, allQueries } = recordingCountDb(() => 7);

    const summary = await getLegislativeActivity(db, NOW, {
      level: 'federal',
      placeId: PLACE_ID,
      q: 'housing',
    });

    expect(summary.byLevel).toEqual([
      { level: 'federal', label: 'Federal', count: 7 },
      { level: 'state', label: 'State', count: 0 },
      { level: 'county', label: 'County', count: 0 },
      { level: 'municipal', label: 'City', count: 0 },
    ]);
    // 1 active level query + 12 monthly queries = 13 queries total
    expect(allQueries).toHaveLength(13);
    for (const q of allQueries) {
      expect(q).toContainEqual(['eq', 'jurisdiction_id', PLACE_ID]);
      expect(q).toContainEqual(['eq', 'jurisdictions.level', 'federal']);
      expect(q).toContainEqual(['textSearch', 'search_tsv', 'housing', { type: 'plain', config: 'english' }]);
    }
  });
});
