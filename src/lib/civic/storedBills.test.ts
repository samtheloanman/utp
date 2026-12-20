import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/supabase', () => ({ supabase: {} }));
import {
  getNextScheduledAction,
  getStoredBill,
  getTally,
  isBillId,
  isProceduralBillTitle,
  listPlaces,
  listStoredBills,
  looksLikeBillNumber,
  tallyPercent,
} from './storedBills';

const ID = '3f2b6c1e-8a4d-4c2b-9e1f-0a1b2c3d4e5f';
const ROW = {
  id: ID, bill_number: '251', title: 'Budget', status: 'Passed', source_url: 'https://sfgov.legistar.com/x',
  updated_at: '2026-11-18T00:00:00Z', jurisdictions: { name: 'San Francisco' },
};

function db(result: unknown) {
  const chain: Record<string, unknown> = {};
  for (const m of ['select', 'order', 'eq']) chain[m] = () => chain;
  chain.limit = async () => result;
  chain.maybeSingle = async () => result;
  return { from: () => chain } as never;
}

/** Records every query-builder call so a test can assert the filter and ordering. */
function recordingDb(result: unknown) {
  const calls: Array<[string, ...unknown[]]> = [];
  const chain: Record<string, unknown> = { then: (r: (v: unknown) => unknown) => Promise.resolve(result).then(r) };
  for (const m of ['select', 'order', 'eq', 'in', 'limit', 'ilike', 'textSearch']) chain[m] = (...a: unknown[]) => { calls.push([m, ...a]); return chain; };
  return { db: { from: (t: string) => { calls.push(['from', t]); return chain; } } as never, calls };
}

describe('stored bills', () => {
  it('filters by place and lists the newest introduced bills first', async () => {
    const { db: d, calls } = recordingDb({ data: [ROW], error: null });
    await listStoredBills(10, d, ID);
    expect(calls).toContainEqual(['eq', 'jurisdiction_id', ID]);
    expect(calls.find((c) => c[0] === 'order')).toEqual(['order', 'introduced_date', { ascending: false, nullsFirst: false }]);
  });

  it('ignores a place filter that is not a UUID', async () => {
    const { db: d, calls } = recordingDb({ data: [], error: null });
    await listStoredBills(10, d, "x' or 1=1");
    expect(calls.some((c) => c[0] === 'eq')).toBe(false);
  });

  it('lists the covered places by name', async () => {
    const { db: d, calls } = recordingDb({ data: [{ id: ID, name: 'Austin' }], error: null });
    expect(await listPlaces(d)).toEqual([{ id: ID, name: 'Austin' }]);
    expect(calls).toContainEqual(['from', 'jurisdictions']);
  });

  it('logs a failed read instead of hiding it', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await listStoredBills(10, db({ data: null, error: { code: 'PGRST301' } }))).toEqual([]);
    expect(spy).toHaveBeenCalledWith('bills read failed', { code: 'PGRST301' });
    spy.mockRestore();
  });

  it('maps rows and reads the place name', async () => {
    expect(await listStoredBills(10, db({ data: [ROW], error: null }))).toEqual([
      { id: ID, number: '251', title: 'Budget', status: 'Passed', sourceUrl: 'https://sfgov.legistar.com/x', updatedAt: '2026-11-18T00:00:00Z', place: 'San Francisco' },
    ]);
  });

  it('returns an empty list when the read fails', async () => {
    expect(await listStoredBills(10, db({ data: null, error: { code: 'X' } }))).toEqual([]);
  });

  it('does not query for an id that is not a UUID', async () => {
    expect(isBillId('ab-1265')).toBe(false);
    expect(await getStoredBill('ab-1265', { from: () => { throw new Error('queried'); } } as never)).toBeNull();
  });

  it('reads one bill and its tally', async () => {
    expect((await getStoredBill(ID, db({ data: { ...ROW, jurisdictions: [{ name: 'SF' }] }, error: null })))?.place).toBe('SF');
    expect(await getTally(ID, db({ data: { civic_proposal_options: [{ option_key: 'for', vote_count: 3 }, { option_key: 'against', vote_count: 1 }, { option_key: 'unsure', vote_count: 0 }] } }))).toEqual({ for: 3, against: 1, unsure: 0, total: 4 });
    expect(await getTally(ID, db({ data: null }))).toEqual({ for: 0, against: 0, unsure: 0, total: 0 });
  });

  it('turns a tally into whole percentages', () => {
    expect(tallyPercent({ for: 3, against: 1, unsure: 0, total: 4 })).toEqual({ for: 75, against: 25, unsure: 0 });
    expect(tallyPercent({ for: 0, against: 0, unsure: 0, total: 0 })).toEqual({ for: 0, against: 0, unsure: 0 });
  });

  it('filters by government level and routes exact bill-ID vs Postgres FTS queries', async () => {
    expect(looksLikeBillNumber('HR.123')).toBe(true);
    expect(looksLikeBillNumber('H.R. 1234')).toBe(true);
    expect(looksLikeBillNumber('S.Res. 45')).toBe(true);
    expect(looksLikeBillNumber('AB-1265')).toBe(true);
    expect(looksLikeBillNumber('affordable housing')).toBe(false);

    const { db: d1, calls: c1 } = recordingDb({ data: [], error: null });
    await listStoredBills(20, d1, undefined, { level: 'federal', q: 'HR.123' });
    expect(c1).toContainEqual(['eq', 'jurisdictions.level', 'federal']);
    expect(c1).toContainEqual(['ilike', 'bill_number', '%HR.123%']);

    const { db: d2, calls: c2 } = recordingDb({ data: [], error: null });
    await listStoredBills(20, d2, undefined, { level: 'municipal', q: 'housing transit' });
    expect(c2).toContainEqual(['in', 'jurisdictions.level', ['municipal', 'local']]);
    expect(c2).toContainEqual(['textSearch', 'search_tsv', 'housing transit', { type: 'plain', config: 'english' }]);
  });

  it('finds the earliest confirmed upcoming scheduled action without fabricating dates', () => {
    const now = new Date('2026-12-18T00:00:00Z');
    const next = getNextScheduledAction(
      [
        { id: '1', billId: ID, actionDate: '2026-12-01', actionText: 'Introduced', actionType: 'introduction', chamber: null },
        { id: '2', billId: ID, actionDate: '2026-12-28', actionText: 'Council vote', actionType: 'scheduled', chamber: 'Council' },
        { id: '3', billId: ID, actionDate: '2026-12-22', actionText: 'Committee hearing', actionType: 'scheduled', chamber: 'Committee' },
      ],
      now,
    );
    expect(next?.id).toBe('3');
    expect(
      getNextScheduledAction(
        [{ id: '1', billId: ID, actionDate: '2026-12-01', actionText: 'Introduced', actionType: 'introduction', chamber: null }],
        now,
      ),
    ).toBeNull();
  });

  it('hides procedural agenda items by default and includes them when includeProcedural is true', async () => {
    expect(isProceduralBillTitle('Call to order and Roll Call')).toBe(true);
    expect(isProceduralBillTitle('Land Acknowledgment')).toBe(true);
    expect(isProceduralBillTitle('Approval of Meeting Minutes')).toBe(true);
    expect(isProceduralBillTitle('RECORDING FOR THE ENTIRE MEETING')).toBe(true);
    expect(isProceduralBillTitle('Affordable Housing Preservation Act')).toBe(false);

    const rows = [
      ROW,
      { ...ROW, id: '2', title: 'Call to order and Roll Call' },
      { ...ROW, id: '3', title: 'Land Acknowledgment' },
    ];
    const hidden = await listStoredBills(10, db({ data: rows, error: null }));
    expect(hidden.map((b) => b.title)).toEqual(['Budget']);

    const shown = await listStoredBills(10, db({ data: rows, error: null }), undefined, { includeProcedural: true });
    expect(shown).toHaveLength(3);
  });
});
