import { recordHash } from './hash';
import { civicHeaders, clampDateToToday, withTimeout } from './http';
import type { CivicBill, CivicBillAction, SourceAdapter, SourceResult } from './types';

const SOURCE = { name: 'Open States (California)', url: 'https://openstates.org/ca/bills/' };

interface Deps {
  apiKey?: string;
  fetch?: typeof fetch;
  now?: () => Date;
  timeoutMs?: number;
}

const str = (v: unknown): string => (typeof v === 'string' ? v : '');

/** California state adapter. Live run is BLOCKED until an OpenStates key exists in an approved store. */
export function openStatesAdapter(d: Deps): SourceAdapter {
  const doFetch = d.fetch ?? fetch;
  const now = d.now ?? (() => new Date());
  const fail = (error: string): SourceResult<CivicBill> => ({
    status: 'unavailable', items: [], fetchedAt: null, source: SOURCE, error,
  });

  return {
    id: 'openstates-ca',
    jurisdictionCode: 'US-CA',
    async fetchBills({ limit, signal }) {
      if (!d.apiKey) return fail('OPENSTATES_API_KEY not configured');
      try {
        const res = await doFetch(
          `https://v3.openstates.org/bills?jurisdiction=California&sort=updated_desc&per_page=${Math.min(limit, 20)}`,
          { signal: withTimeout(signal, d.timeoutMs), headers: civicHeaders({ 'X-API-KEY': d.apiKey }) },
        );
        if (!res.ok) return fail(`Open States HTTP ${res.status}`);
        const data = (await res.json()) as { results?: unknown };
        if (!Array.isArray(data.results)) return fail('Open States response missing results');
        const currentNow = now();
        const items: CivicBill[] = data.results.map((raw) => {
          const b = raw as Record<string, unknown>;
          const externalId = `ca-${str(b.id)}`;
          const introducedDate = clampDateToToday(str(b.first_action_date) || null, currentNow);
          const latestActionDate = clampDateToToday(str(b.latest_action_date) || null, currentNow);
          const latestActionText = str(b.latest_action_description) || null;
          const passedDate = clampDateToToday(str(b.latest_passage_date) || null, currentNow);
          const fromOrg = (b.from_organization ?? {}) as Record<string, unknown>;
          const chamber = str(fromOrg.name) || null;
          const classification = Array.isArray(b.classification) && typeof b.classification[0] === 'string'
            ? b.classification[0]
            : null;
          const actions: CivicBillAction[] = [];
          if (introducedDate) {
            actions.push({ actionDate: introducedDate, actionText: 'Introduced', actionType: 'introduction', chamber });
          }
          if (latestActionDate && latestActionText) {
            actions.push({ actionDate: latestActionDate, actionText: latestActionText, actionType: 'action', chamber });
          }
          if (passedDate) {
            actions.push({ actionDate: passedDate, actionText: 'Passed chamber', actionType: 'passage', chamber });
          }
          return {
            externalId,
            jurisdictionCode: 'US-CA',
            number: str(b.identifier),
            title: str(b.title) || 'Untitled',
            status: latestActionText || 'Unknown',
            introducedDate,
            sourceUrl: str(b.openstates_url) || SOURCE.url,
            recordHash: recordHash({
              externalId,
              updateDate: str(b.updated_at),
              latestActionText: str(b.latest_action_description),
            }),
            matterType: classification,
            passedDate,
            lastActionDate: latestActionDate ?? passedDate ?? introducedDate,
            lastActionText: latestActionText,
            chamber,
            actions,
          };
        });
        return { status: 'live', items, fetchedAt: currentNow.toISOString(), source: SOURCE };
      } catch (e) {
        return fail(e instanceof Error ? e.message : 'fetch failed');
      }
    },
  };
}
