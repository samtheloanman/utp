import { describe, expect, it, vi } from 'vitest';
import {
  FROZEN_LEGISTAR_CLIENTS,
  isFrozenLegistarClient,
  isSubstantiveMatterType,
  legistarAdapter,
  LEGISTAR_JURISDICTIONS,
} from './legistar';
import { CIVIC_USER_AGENT } from './http';

const NOW = new Date('2026-11-17T12:00:00.000Z');
const SF = LEGISTAR_JURISDICTIONS.find((j) => j.client === 'sfgov')!;
const row = (id: number, status = 'Pending Committee Action', title = `Title ${id}`) => ({
  MatterId: id, MatterGuid: `G-${id}`, MatterFile: `25${id}`, MatterName: `Name ${id}`,
  MatterTitle: title, MatterStatusName: status, MatterIntroDate: '2025-10-01T00:00:00',
  MatterLastModifiedUtc: '2025-11-03T20:38:19.147',
});
const ok = (rows: unknown) => vi.fn(async () => new Response(JSON.stringify(rows), { status: 200 })) as unknown as typeof fetch;
const mk = (f: typeof fetch) => legistarAdapter(SF, { fetch: f, now: () => NOW });

describe('legistarAdapter', () => {
  it('maps matters to bills with OCD jurisdiction and detail URL', async () => {
    const r = await mk(ok([row(1), row(2)])).fetchBills({ limit: 5 });
    expect(r.status).toBe('live');
    expect(r.fetchedAt).toBe(NOW.toISOString());
    expect(r.items).toHaveLength(2);
    expect(r.items[0]).toMatchObject({
      externalId: 'legistar-sfgov-1', jurisdictionCode: SF.ocdId, number: '251',
      title: 'Title 1', status: 'Pending Committee Action', introducedDate: '2025-10-01',
      sourceUrl: 'https://sfgov.legistar.com/LegislationDetail.aspx?ID=1&GUID=G-1',
    });
  });
  it('requests newest first and caps the page size', async () => {
    const f = ok([]);
    await mk(f).fetchBills({ limit: 500 });
    const url = (f as unknown as { mock: { calls: [string][] } }).mock.calls[0][0];
    expect(url).toContain('https://webapi.legistar.com/v1/sfgov/matters');
    expect(url).toContain('$top=50');
    expect(url).toContain('MatterLastModifiedUtc%20desc');
  });
  it('unavailable on HTTP error, network error, non-array body', async () => {
    for (const f of [
      vi.fn(async () => new Response('x', { status: 500 })),
      vi.fn(async () => { throw new Error('boom'); }),
      vi.fn(async () => new Response('{"a":1}', { status: 200 })),
    ]) {
      const r = await mk(f as unknown as typeof fetch).fetchBills({ limit: 5 });
      expect(r.status).toBe('unavailable');
      expect(r.items).toEqual([]);
    }
  });
  it('hash stable and changes when status changes', async () => {
    const h = async (s?: string) => (await mk(ok([row(1, s)])).fetchBills({ limit: 1 })).items[0].recordHash;
    expect(await h()).toBe(await h());
    expect(await h()).not.toBe(await h('Passed'));
  });
  it('hash changes when only the title changes', async () => {
    const h = async (title?: string) => (await mk(ok([row(1, undefined, title)])).fetchBills({ limit: 1 })).items[0].recordHash;
    expect(await h()).not.toBe(await h('Amended title'));
  });
  it('registry has unique clients and valid OCD ids', () => {
    const clients = LEGISTAR_JURISDICTIONS.map((j) => j.client);
    expect(new Set(clients).size).toBe(clients.length);
    for (const j of LEGISTAR_JURISDICTIONS) expect(j.ocdId).toMatch(/^ocd-division\/country:us\/state:[a-z]{2}\/(place|county):[a-z_]+$/);
  });

  it('sends User-Agent header on Legistar requests', async () => {
    const f = ok([]);
    await mk(f).fetchBills({ limit: 5 });
    const init = (f as unknown as { mock: { calls: [string, RequestInit][] } }).mock.calls[0][1];
    expect((init.headers as Record<string, string>)['User-Agent']).toBe(CIVIC_USER_AGENT);
  });

  it('strips procedural boilerplate MatterTypeName while keeping substantive bills', async () => {
    expect(isSubstantiveMatterType('Ordinance')).toBe(true);
    expect(isSubstantiveMatterType('Resolution')).toBe(true);
    expect(isSubstantiveMatterType('Communication')).toBe(false);
    expect(isSubstantiveMatterType('Ceremonial Proclamation')).toBe(false);
    expect(isSubstantiveMatterType('Minutes')).toBe(false);

    const r = await mk(
      ok([
        { ...row(1), MatterTypeName: 'Ordinance', MatterPassedDate: '2026-11-10T00:00:00' },
        { ...row(2), MatterTypeName: 'Communication' },
        { ...row(3), MatterTypeName: 'Proclamation' },
      ]),
    ).fetchBills({ limit: 10 });
    expect(r.items).toHaveLength(1);
    expect(r.items[0].matterType).toBe('Ordinance');
    expect(r.items[0].passedDate).toBe('2026-11-10');
    expect(r.items[0].actions?.some((a) => a.actionType === 'passage')).toBe(true);
  });

  it('clamps dirty future MatterIntroDate (2027-2030) to null and keeps scheduled agenda actions', async () => {
    const r = await mk(
      ok([
        {
          ...row(9),
          MatterIntroDate: '2029-03-01T00:00:00',
          MatterAgendaDate: '2026-11-25T00:00:00',
          MatterTypeName: 'Ordinance',
        },
      ]),
    ).fetchBills({ limit: 5 });
    expect(r.items[0].introducedDate).toBeNull();
    expect(r.items[0].actions?.some((a) => a.actionType === 'scheduled' && a.actionDate === '2026-11-25')).toBe(true);
  });

  it('never fabricates a legislative action from MatterLastModifiedUtc clerical edits', async () => {
    const r = await mk(
      ok([
        {
          ...row(11),
          MatterIntroDate: '2026-11-01T00:00:00',
          MatterPassedDate: null,
          MatterAgendaDate: null,
          MatterEnactmentDate: null,
          MatterLastModifiedUtc: '2026-11-18T14:00:00Z',
          MatterStatusName: 'In Committee',
          MatterTypeName: 'Ordinance',
        },
      ]),
    ).fetchBills({ limit: 5 });
    expect(r.items[0].lastActionDate).toBe('2026-11-01');
    expect(r.items[0].actions).toEqual([
      {
        actionDate: '2026-11-01',
        actionText: 'Ordinance introduced',
        actionType: 'introduction',
        chamber: null,
      },
    ]);
    expect(r.items[0].actions?.some((a) => a.actionDate === '2026-11-18')).toBe(false);
  });

  it('marks exactly the 6 frozen Legistar endpoints as stale', () => {
    const stale = LEGISTAR_JURISDICTIONS.filter((j) => isFrozenLegistarClient(j.client)).map((j) => j.client);
    expect(new Set(stale)).toEqual(FROZEN_LEGISTAR_CLIENTS);
    expect(stale).toHaveLength(6);
  });
});
