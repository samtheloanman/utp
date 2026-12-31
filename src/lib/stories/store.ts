import { supabase } from '@/lib/supabase';
import type { EditorialLens } from '@/lib/news/sources';
import { buildCoverage, SOURCE_BY_ID, type CoverageRow } from './coverage';
import { takePage, type Cursor } from './cursor';
import type { StoryDto, StoryPage } from './types';

interface StoryRow extends CoverageRow {
  id: string;
  lens: EditorialLens;
  thumbnail_url: string | null;
  topic_slug: string | null;
  event_id: string | null;
  published_at: string;
  updated_at: string;
  comment_count: number;
}

export class StoryQueryError extends Error {}

async function callRpc<T>(name: string, args: Record<string, unknown>): Promise<T[]> {
  const { data, error } = await supabase.rpc(name, args).abortSignal(AbortSignal.timeout(8_000));
  if (error) throw new StoryQueryError(`${name}: ${error.code ?? ''} ${error.message}`);
  return (data ?? []) as T[];
}

async function withCoverage(rows: StoryRow[]): Promise<StoryDto[]> {
  const events = [...new Set(rows.flatMap((r) => r.event_id ?? []))];
  const related = events.length
    ? await callRpc<CoverageRow & { event_id: string }>('event_coverage', { p_event_ids: events })
    : [];
  return rows.map((row) => ({
    // The story itself always counts for its outlet, even when the outlet has a newer one.
    ...buildCoverage([row, ...related.filter((r) => r.event_id === row.event_id)]),
    id: row.id,
    title: row.title,
    url: row.url,
    sourceId: row.source_id,
    sourceName: SOURCE_BY_ID.get(row.source_id)?.name ?? row.source_id,
    lens: row.lens,
    rawExcerpt: row.raw_excerpt,
    thumbnailUrl: row.thumbnail_url,
    topicSlug: row.topic_slug,
    eventId: row.event_id,
    commentCount: Number(row.comment_count),
    publishedAt: row.published_at,
    updatedAt: row.updated_at,
  }));
}

export async function listStories(opts: { topic: string | null; cursor: Cursor | null; limit: number }): Promise<StoryPage> {
  const rows = await callRpc<StoryRow>('list_stories', {
    p_topic: opts.topic,
    p_before_at: opts.cursor?.at ?? null,
    p_before_id: opts.cursor?.id ?? null,
    p_limit: opts.limit + 1,
  });
  const { page, nextCursor } = takePage(rows, opts.limit, (r) => ({ at: r.published_at, id: r.id }));
  return { stories: await withCoverage(page), nextCursor };
}

export async function getStory(id: string): Promise<StoryDto | null> {
  const [story] = await withCoverage(await callRpc<StoryRow>('list_stories', { p_id: id, p_limit: 1 }));
  return story ?? null;
}
