import { NEWS_SOURCES, type EditorialLens } from '@/lib/news/sources';
import type { LensGroup, StoryCoverage } from './types';

const LENS_GROUP: Record<EditorialLens, LensGroup> = {
  left_independent: 'left',
  center_investigative: 'center',
  right_independent: 'right',
  libertarian: 'independent',
  cross_partisan_populist: 'independent',
  heterodox_independent: 'independent',
  multipolar_global: 'independent',
  non_aligned: 'independent',
};
const MIN_SOURCES_FOR_BLINDSPOT = 3;

export const SOURCE_BY_ID = new Map(NEWS_SOURCES.map((s) => [s.id, s]));

export interface CoverageRow {
  source_id: string;
  url: string;
  title: string;
  raw_excerpt: string;
}

function perLens<T>(make: () => T): Record<LensGroup, T> {
  return { left: make(), center: make(), right: make(), independent: make() };
}

/** Counts outlets, not articles. Rows from outlets no longer in the registry are left out. */
export function buildCoverage(rows: readonly CoverageRow[]): StoryCoverage {
  const outletsByLens = perLens<StoryCoverage['outletsByLens'][LensGroup]>(() => []);
  const rawExcerptsByLens = perLens<StoryCoverage['rawExcerptsByLens'][LensGroup]>(() => []);
  const counted = new Set<string>();

  for (const row of rows) {
    const source = SOURCE_BY_ID.get(row.source_id);
    if (!source || counted.has(source.id)) continue;
    counted.add(source.id);
    const group = LENS_GROUP[source.editorialLens];
    outletsByLens[group].push({
      name: source.name,
      domain: new URL(source.siteUrl).hostname.replace(/^www\./, ''),
      url: row.url,
      lens: source.editorialLens,
      ownerType: source.fundingModel,
    });
    rawExcerptsByLens[group].push({ outlet: source.name, url: row.url, excerpt: row.raw_excerpt || row.title });
  }

  const countsByLens = {
    left: outletsByLens.left.length,
    center: outletsByLens.center.length,
    right: outletsByLens.right.length,
    independent: outletsByLens.independent.length,
  };
  return {
    totalSources: counted.size,
    countsByLens,
    outletsByLens,
    rawExcerptsByLens,
    isBlindspot:
      counted.size >= MIN_SOURCES_FOR_BLINDSPOT && (countsByLens.left === 0) !== (countsByLens.right === 0),
  };
}
