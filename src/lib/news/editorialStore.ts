import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';
import {
  safeHref,
  type ArticleSolutionSummary,
  type CitedArticleSource,
  type PublishedEditorialArticle,
} from './syndication';

interface EditorialArticleRow {
  id: string;
  slug: string;
  title: string;
  subtitle: string | null;
  final_summary: string;
  final_body: string;
  key_takeaways: unknown;
  cited_sources: unknown;
  correlated_solutions: unknown;
  status: 'draft' | 'published' | 'archived';
  license: string | null;
  published_at: string | null;
  approved_at: string | null;
  human_editor_id: string | null;
}

const ARTICLE_COLUMNS =
  'id,slug,title,subtitle,final_summary,final_body,key_takeaways,cited_sources,correlated_solutions,status,license,published_at,approved_at,human_editor_id';

const SLUG_RE = /^[a-z0-9][a-z0-9-]{2,140}$/;

function parseStringArray(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((v): v is string => typeof v === 'string' && v.trim().length > 0);
}

function parseCitedSources(raw: unknown): CitedArticleSource[] {
  if (!Array.isArray(raw)) return [];
  const out: CitedArticleSource[] = [];
  for (const entry of raw) {
    if (entry && typeof entry === 'object') {
      const rec = entry as Record<string, unknown>;
      const url = typeof rec.url === 'string' ? safeHref(rec.url) : null;
      if (typeof rec.name === 'string' && url) {
        out.push({
          name: rec.name,
          url,
          ...(typeof rec.lens === 'string' ? { lens: rec.lens } : {}),
        });
      }
    }
  }
  return out;
}

function parseSolutions(raw: unknown): ArticleSolutionSummary[] {
  if (!Array.isArray(raw)) return [];
  const out: ArticleSolutionSummary[] = [];
  for (const entry of raw) {
    if (entry && typeof entry === 'object') {
      const rec = entry as Record<string, unknown>;
      if (typeof rec.title === 'string' && typeof rec.mechanism === 'string') {
        out.push({ title: rec.title, mechanism: rec.mechanism });
      }
    }
  }
  return out;
}

export function mapEditorialArticleRow(row: EditorialArticleRow): PublishedEditorialArticle {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    subtitle: row.subtitle,
    finalSummary: row.final_summary,
    finalBody: row.final_body,
    keyTakeaways: parseStringArray(row.key_takeaways),
    citedSources: parseCitedSources(row.cited_sources),
    correlatedSolutions: parseSolutions(row.correlated_solutions),
    status: row.status,
    license: row.license ?? 'CC-BY-4.0',
    publishedAt: row.published_at,
    approvedAt: row.approved_at,
    humanEditorId: row.human_editor_id,
  };
}

export async function listPublishedEditorialArticles(
  limit = 20,
  db: SupabaseClient = supabase,
): Promise<PublishedEditorialArticle[]> {
  if (typeof db?.from !== 'function') return [];
  const { data, error } = await db
    .from('news_editorial_articles')
    .select(ARTICLE_COLUMNS)
    .eq('status', 'published')
    .order('published_at', { ascending: false })
    .limit(limit);
  if (error || !Array.isArray(data)) return [];
  return (data as unknown as EditorialArticleRow[]).map(mapEditorialArticleRow);
}

export async function getPublishedEditorialArticleBySlug(
  slug: string,
  db: SupabaseClient = supabase,
): Promise<PublishedEditorialArticle | null> {
  const normalized = slug.trim().toLowerCase();
  if (!SLUG_RE.test(normalized) || typeof db?.from !== 'function') return null;
  const { data, error } = await db
    .from('news_editorial_articles')
    .select(ARTICLE_COLUMNS)
    .eq('slug', normalized)
    .eq('status', 'published')
    .maybeSingle();
  if (error || !data) return null;
  return mapEditorialArticleRow(data as unknown as EditorialArticleRow);
}
