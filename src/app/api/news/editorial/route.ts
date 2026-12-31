import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/supabaseAuth/requireUser';
import { createUserScopedClient } from '@/lib/supabaseAuth/userClient';
import { UUID_RE, readJsonBody, rpcErrorResponse } from '@/lib/api/social';
import { fetchIndependentNews } from '@/lib/news/rss';
import { getIndependentSources } from '@/lib/news/sources';
import { buildStoryClustersAndPatterns } from '@/lib/news/patterns';
import { generateVerboseClusterDossier } from '@/lib/news/analysis';
import { correlateOppositeViews } from '@/lib/news/solutions';
import { listStoredBills } from '@/lib/civic/storedBills';

const SLUG_RE = /^[a-z0-9][a-z0-9-]{2,140}$/;

function str(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

/** GET /api/news/editorial — moderator-only queue of logged research dossiers & human editorial articles. */
export async function GET(req: NextRequest) {
  const auth = await requireUser(req);
  if ('error' in auth) return auth.error;

  const client = createUserScopedClient(auth.accessToken);
  const { data, error } = await client.rpc('editorial_review_queue');
  if (error) return rpcErrorResponse(error, 'editorial_review_queue');
  return NextResponse.json(data);
}

async function handleRunAutoresearch(accessToken: string) {
  const client = createUserScopedClient(accessToken);
  const [{ items }, bills] = await Promise.all([
    fetchIndependentNews(getIndependentSources({ includePublicBroadcasters: false }), 4),
    listStoredBills(40),
  ]);
  const graph = buildStoryClustersAndPatterns(items, bills);
  const topClusters = graph.clusters.slice(0, 5);
  const loggedIds: string[] = [];

  for (const cluster of topClusters) {
    const dossier = generateVerboseClusterDossier(cluster);
    const opposite = correlateOppositeViews(cluster);
    const { data, error } = await client.rpc('log_news_research_dossier', {
      p_cluster_key: cluster.clusterKey,
      p_headline: dossier.headline,
      p_executive_summary: dossier.executiveSummary,
      p_key_points: dossier.keyPoints,
      p_takeaways: dossier.keyTakeaways,
      p_pattern_bridges: cluster.patternBridges,
      p_opposite_view_matrix: opposite,
      p_correlated_solutions: opposite.candidateSolutions,
      p_source_items: cluster.items.map((i) => ({
        name: i.sourceName,
        url: i.link,
        lens: i.editorialLens,
      })),
      p_decision_audit: {
        averageFactScore: cluster.averageFactScore,
        distinctLenses: cluster.distinctLenses,
        isCrossSpectrumConvergence: cluster.isCrossSpectrumConvergence,
      },
    });
    if (error) return rpcErrorResponse(error, 'log_news_research_dossier');
    if (typeof data === 'string') loggedIds.push(data);
  }

  return NextResponse.json({ ok: true, loggedCount: loggedIds.length, ids: loggedIds });
}

async function handleLogSingleDossier(accessToken: string, body: Record<string, unknown>) {
  const clusterKey = str(body.clusterKey);
  const headline = str(body.headline);
  const executiveSummary = str(body.executiveSummary);
  if (clusterKey.length < 3 || headline.length < 5 || executiveSummary.length < 15) {
    return NextResponse.json({ message: 'clusterKey, headline, and executiveSummary are required' }, { status: 400 });
  }

  const client = createUserScopedClient(accessToken);
  const { data, error } = await client.rpc('log_news_research_dossier', {
    p_cluster_key: clusterKey,
    p_headline: headline,
    p_executive_summary: executiveSummary,
    p_key_points: Array.isArray(body.keyPoints) ? body.keyPoints : [],
    p_takeaways: Array.isArray(body.takeaways) ? body.takeaways : [],
    p_pattern_bridges: Array.isArray(body.patternBridges) ? body.patternBridges : [],
    p_opposite_view_matrix: body.oppositeViewMatrix && typeof body.oppositeViewMatrix === 'object' ? body.oppositeViewMatrix : {},
    p_correlated_solutions: Array.isArray(body.correlatedSolutions) ? body.correlatedSolutions : [],
    p_source_items: Array.isArray(body.sourceItems) ? body.sourceItems : [],
    p_decision_audit: body.decisionAudit && typeof body.decisionAudit === 'object' ? body.decisionAudit : {},
  });
  if (error) return rpcErrorResponse(error, 'log_news_research_dossier');
  return NextResponse.json({ ok: true, id: data });
}

async function handleSaveDraft(accessToken: string, body: Record<string, unknown>) {
  const slug = str(body.slug).toLowerCase();
  const title = str(body.title);
  const finalSummary = str(body.finalSummary);
  const dossierId = str(body.dossierId);
  if (!SLUG_RE.test(slug) || title.length < 8 || finalSummary.length < 20) {
    return NextResponse.json({ message: 'Valid slug, title (>=8), and finalSummary (>=20) are required' }, { status: 400 });
  }
  if (dossierId && !UUID_RE.test(dossierId)) {
    return NextResponse.json({ message: 'dossierId must be a valid UUID' }, { status: 400 });
  }

  const client = createUserScopedClient(accessToken);
  const { data, error } = await client.rpc('save_editorial_article_draft', {
    p_slug: slug,
    p_dossier_id: dossierId || null,
    p_title: title,
    p_subtitle: str(body.subtitle) || null,
    p_final_summary: finalSummary,
    p_final_body: typeof body.finalBody === 'string' ? body.finalBody : '',
    p_key_takeaways: Array.isArray(body.keyTakeaways) ? body.keyTakeaways : [],
    p_opposite_view_summary: body.oppositeViewSummary && typeof body.oppositeViewSummary === 'object' ? body.oppositeViewSummary : {},
    p_correlated_solutions: Array.isArray(body.correlatedSolutions) ? body.correlatedSolutions : [],
    p_cited_sources: Array.isArray(body.citedSources) ? body.citedSources : [],
    p_editor_notes: str(body.editorNotes) || null,
  });
  if (error) return rpcErrorResponse(error, 'save_editorial_article_draft');
  return NextResponse.json({ ok: true, id: data });
}

async function handleFinalize(accessToken: string, body: Record<string, unknown>) {
  const articleId = str(body.articleId);
  const finalBody = str(body.finalBody);
  if (!UUID_RE.test(articleId) || finalBody.length < 120) {
    return NextResponse.json(
      { message: 'Valid articleId and human-written finalBody (>= 120 chars) are required' },
      { status: 400 },
    );
  }

  const client = createUserScopedClient(accessToken);
  const { data, error } = await client.rpc('finalize_editorial_article', {
    p_article_id: articleId,
    p_final_body: finalBody,
  });
  if (error) return rpcErrorResponse(error, 'finalize_editorial_article');
  return NextResponse.json({ ok: true, article: data });
}

/** POST /api/news/editorial — moderator actions for logging research, saving human drafts, and finalizing publication. */
export async function POST(req: NextRequest) {
  const auth = await requireUser(req);
  if ('error' in auth) return auth.error;

  const body = await readJsonBody(req);
  if (!body) return NextResponse.json({ message: 'Invalid JSON body' }, { status: 400 });

  switch (body.action) {
    case 'run_autoresearch':
      return handleRunAutoresearch(auth.accessToken);
    case 'log_dossier':
      return handleLogSingleDossier(auth.accessToken, body);
    case 'save_draft':
      return handleSaveDraft(auth.accessToken, body);
    case 'finalize':
      return handleFinalize(auth.accessToken, body);
    default:
      return NextResponse.json({ message: 'Unknown editorial action' }, { status: 400 });
  }
}
