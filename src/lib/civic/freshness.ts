export function classifyFreshness(
  fetchedAt: string | null,
  now: Date,
  maxAgeMs: number,
): 'live' | 'stale' | 'unavailable' {
  if (!fetchedAt) return 'unavailable';
  const t = Date.parse(fetchedAt);
  if (Number.isNaN(t)) return 'unavailable';
  return now.getTime() - t > maxAgeMs ? 'stale' : 'live';
}

/**
 * Six Legistar endpoints verified frozen/stale in live OData census probes.
 * Kept in the registry to preserve bill UUIDs and links, but separated from
 * confirmed-active sources and marked stale in data_sources.
 */
export const FROZEN_LEGISTAR_CLIENTS: ReadonlySet<string> = new Set([
  'detroit',
  'miamidade',
  'chulavista',
  'sfgov',
  'sanantonio',
  'longbeach',
]);

export const isFrozenLegistarClient = (client: string): boolean =>
  FROZEN_LEGISTAR_CLIENTS.has(client.toLowerCase());
