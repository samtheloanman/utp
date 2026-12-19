import { recordHash } from './hash';
import { civicHeaders, clampDateToToday, withTimeout } from './http';
import { FROZEN_LEGISTAR_CLIENTS, isFrozenLegistarClient } from './freshness';
import type { CivicBill, CivicBillAction, SourceAdapter, SourceResult } from './types';

export { FROZEN_LEGISTAR_CLIENTS, isFrozenLegistarClient };

export interface LegistarJurisdiction {
  /** Legistar Web API client slug (webapi.legistar.com/v1/{client}). */
  client: string;
  name: string;
  /** Open Civic Data division id; the global jurisdiction key. */
  ocdId: string;
}

/** Jurisdictions whose Legistar Web API answered on 2026-11-17 (census probe). */
export const LEGISTAR_JURISDICTIONS: readonly LegistarJurisdiction[] = [
  { client: 'lacounty', name: 'Los Angeles County', ocdId: 'ocd-division/country:us/state:ca/county:los_angeles' },
  { client: 'sanjose', name: 'San Jose', ocdId: 'ocd-division/country:us/state:ca/place:san_jose' },
  { client: 'sfgov', name: 'San Francisco', ocdId: 'ocd-division/country:us/state:ca/place:san_francisco' },
  { client: 'oakland', name: 'Oakland', ocdId: 'ocd-division/country:us/state:ca/place:oakland' },
  { client: 'fresno', name: 'Fresno', ocdId: 'ocd-division/country:us/state:ca/place:fresno' },
  { client: 'sacramento', name: 'Sacramento', ocdId: 'ocd-division/country:us/state:ca/place:sacramento' },
  { client: 'longbeach', name: 'Long Beach', ocdId: 'ocd-division/country:us/state:ca/place:long_beach' },
  { client: 'santaclara', name: 'Santa Clara', ocdId: 'ocd-division/country:us/state:ca/place:santa_clara' },
  { client: 'sanbernardino', name: 'San Bernardino', ocdId: 'ocd-division/country:us/state:ca/place:san_bernardino' },
  { client: 'stockton', name: 'Stockton', ocdId: 'ocd-division/country:us/state:ca/place:stockton' },
  { client: 'riversideca', name: 'Riverside', ocdId: 'ocd-division/country:us/state:ca/place:riverside' },
  { client: 'chulavista', name: 'Chula Vista', ocdId: 'ocd-division/country:us/state:ca/place:chula_vista' },
  { client: 'sanmateocounty', name: 'San Mateo County', ocdId: 'ocd-division/country:us/state:ca/county:san_mateo' },
  { client: 'phoenix', name: 'Phoenix', ocdId: 'ocd-division/country:us/state:az/place:phoenix' },
  { client: 'maricopa', name: 'Maricopa County', ocdId: 'ocd-division/country:us/state:az/county:maricopa' },
  { client: 'pima', name: 'Pima County', ocdId: 'ocd-division/country:us/state:az/county:pima' },
  { client: 'seattle', name: 'Seattle', ocdId: 'ocd-division/country:us/state:wa/place:seattle' },
  { client: 'kingcounty', name: 'King County', ocdId: 'ocd-division/country:us/state:wa/county:king' },
  { client: 'denver', name: 'Denver', ocdId: 'ocd-division/country:us/state:co/place:denver' },
  { client: 'boston', name: 'Boston', ocdId: 'ocd-division/country:us/state:ma/place:boston' },
  { client: 'miamidade', name: 'Miami-Dade County', ocdId: 'ocd-division/country:us/state:fl/county:miami_dade' },
  { client: 'hillsboroughcounty', name: 'Hillsborough County', ocdId: 'ocd-division/country:us/state:fl/county:hillsborough' },
  { client: 'baltimore', name: 'Baltimore', ocdId: 'ocd-division/country:us/state:md/place:baltimore' },
  { client: 'detroit', name: 'Detroit', ocdId: 'ocd-division/country:us/state:mi/place:detroit' },
  { client: 'columbus', name: 'Columbus', ocdId: 'ocd-division/country:us/state:oh/place:columbus' },
  { client: 'pittsburgh', name: 'Pittsburgh', ocdId: 'ocd-division/country:us/state:pa/place:pittsburgh' },
  { client: 'milwaukee', name: 'Milwaukee', ocdId: 'ocd-division/country:us/state:wi/place:milwaukee' },
  { client: 'nashville', name: 'Nashville', ocdId: 'ocd-division/country:us/state:tn/place:nashville' },
  { client: 'mecklenburg', name: 'Mecklenburg County', ocdId: 'ocd-division/country:us/state:nc/county:mecklenburg' },
  { client: 'wake', name: 'Wake County', ocdId: 'ocd-division/country:us/state:nc/county:wake' },
  { client: 'sanantonio', name: 'San Antonio', ocdId: 'ocd-division/country:us/state:tx/place:san_antonio' },
  { client: 'louisville', name: 'Louisville', ocdId: 'ocd-division/country:us/state:ky/place:louisville' },
  { client: 'kansascity', name: 'Kansas City', ocdId: 'ocd-division/country:us/state:mo/place:kansas_city' },
];

/**
 * Procedural / ceremonial MatterTypeName patterns that make up 35-60% of
 * Legistar feeds without representing substantive legislation.
 */
const BOILERPLATE_MATTER_TYPE_RE =
  /\b(communication|minutes|proclamation|ceremonial|presentation|public comment|informational|report|appointment|petition|notice|claim|commendation|adjournment|agenda|consent|briefing|discussion|recognition|tribute|certificate|condolence|memorial|greeting)\b/i;

export function isSubstantiveMatterType(matterType: string | null | undefined): boolean {
  if (!matterType || !matterType.trim()) return true;
  return !BOILERPLATE_MATTER_TYPE_RE.test(matterType);
}

interface Deps {
  fetch?: typeof fetch;
  now?: () => Date;
  timeoutMs?: number;
}

const MAX_PAGE = 50;
const ISO_DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const day = (v: unknown): string | null => str(v).slice(0, 10) || null;

function validDay(v: unknown): string | null {
  const d = day(v);
  if (!d || !ISO_DAY_RE.test(d)) return null;
  if (Number.isNaN(Date.parse(`${d}T00:00:00Z`))) return null;
  if (d < '1900-01-01' || d > '2100-01-01') return null;
  return d;
}

function buildLegistarActions(
  m: Record<string, unknown>,
  introducedDate: string | null,
  passedDate: string | null,
  enactmentDate: string | null,
  agendaDay: string | null,
  status: string,
  matterType: string | null,
  chamber: string | null,
  currentNow: Date,
): CivicBillAction[] {
  const actions: CivicBillAction[] = [];
  const seen = new Set<string>();
  const add = (actionDate: string | null, actionText: string, actionType: string) => {
    if (!actionDate || !actionText.trim()) return;
    const key = `${actionDate}|${actionText.trim()}`;
    if (seen.has(key)) return;
    seen.add(key);
    actions.push({ actionDate, actionText: actionText.trim(), actionType, chamber });
  };

  if (introducedDate) {
    add(introducedDate, matterType ? `${matterType} introduced` : 'Introduced', 'introduction');
  }
  if (agendaDay) {
    const todayIso = currentNow.toISOString().slice(0, 10);
    const isFuture = agendaDay > todayIso;
    add(
      agendaDay,
      isFuture ? `Scheduled on agenda (${status})` : `Agenda item (${status})`,
      isFuture ? 'scheduled' : 'agenda',
    );
  }
  if (passedDate) {
    add(passedDate, matterType ? `${matterType} passed` : 'Passed', 'passage');
  }
  if (enactmentDate) {
    add(enactmentDate, matterType ? `${matterType} enacted` : 'Enacted', 'enactment');
  }
  return actions;
}

function toBill(j: LegistarJurisdiction, m: Record<string, unknown>, currentNow: Date): CivicBill {
  const id = String(m.MatterId ?? '');
  const externalId = `legistar-${j.client}-${id}`;
  const status = str(m.MatterStatusName) || 'Unknown';
  const title = str(m.MatterTitle) || str(m.MatterName) || 'Untitled';
  const matterType = str(m.MatterTypeName).trim() || null;
  const chamber = str(m.MatterBodyName).trim() || null;
  const todayIso = currentNow.toISOString().slice(0, 10);
  const introducedDate = clampDateToToday(day(m.MatterIntroDate), currentNow);
  const passedDate = clampDateToToday(day(m.MatterPassedDate), currentNow);
  const enactmentDate = clampDateToToday(day(m.MatterEnactmentDate), currentNow);
  const agendaDay = validDay(m.MatterAgendaDate);
  const pastAgendaDay = agendaDay && agendaDay <= todayIso ? agendaDay : null;
  // Never use MatterLastModifiedUtc as a legislative action date — clerical edits are not actions.
  const lastActionDate = enactmentDate ?? passedDate ?? pastAgendaDay ?? introducedDate;
  const lastActionText = enactmentDate
    ? `Enacted (${status})`
    : passedDate
      ? `Passed (${status})`
      : pastAgendaDay
        ? `Agenda item (${status})`
        : introducedDate
          ? status !== 'Unknown'
            ? status
            : 'Introduced'
          : null;
  const actions = buildLegistarActions(
    m,
    introducedDate,
    passedDate,
    enactmentDate,
    agendaDay,
    status,
    matterType,
    chamber,
    currentNow,
  );
  return {
    externalId,
    jurisdictionCode: j.ocdId,
    number: str(m.MatterFile) || id,
    title,
    status,
    introducedDate,
    sourceUrl: `https://${j.client}.legistar.com/LegislationDetail.aspx?ID=${id}&GUID=${str(m.MatterGuid)}`,
    recordHash: recordHash({ externalId, updateDate: str(m.MatterLastModifiedUtc), latestActionText: status, title }),
    matterType,
    passedDate,
    lastActionDate,
    lastActionText,
    chamber,
    actions,
  };
}

/** Local-government adapter for any Legistar (Granicus) client. Public API, no key. */
export function legistarAdapter(j: LegistarJurisdiction, d: Deps = {}): SourceAdapter {
  const doFetch = d.fetch ?? fetch;
  const now = d.now ?? (() => new Date());
  const source = { name: `Legistar (${j.name})`, url: `https://${j.client}.legistar.com/Legislation.aspx` };
  const fail = (error: string): SourceResult<CivicBill> => ({ status: 'unavailable', items: [], fetchedAt: null, source, error });

  return {
    id: `legistar-${j.client}`,
    jurisdictionCode: j.ocdId,
    async fetchBills({ limit, signal }) {
      const top = Math.min(Math.max(limit, 1), MAX_PAGE);
      const url = `https://webapi.legistar.com/v1/${j.client}/matters?$top=${top}&$orderby=MatterLastModifiedUtc%20desc`;
      try {
        const res = await doFetch(url, {
          signal: withTimeout(signal, d.timeoutMs),
          headers: civicHeaders(),
        });
        if (!res.ok) return fail(`Legistar HTTP ${res.status}`);
        const data: unknown = await res.json();
        if (!Array.isArray(data)) return fail('Legistar response is not an array');
        const currentNow = now();
        const items = data
          .filter((m) => isSubstantiveMatterType(str((m as Record<string, unknown>).MatterTypeName)))
          .map((m) => toBill(j, m as Record<string, unknown>, currentNow));
        return { status: 'live', items, fetchedAt: currentNow.toISOString(), source };
      } catch (e) {
        return fail(e instanceof Error ? e.message : 'fetch failed');
      }
    },
  };
}
