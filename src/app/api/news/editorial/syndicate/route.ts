import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/supabaseAuth/requireUser';
import { createUserScopedClient } from '@/lib/supabaseAuth/userClient';
import { UUID_RE, readJsonBody, rpcErrorResponse } from '@/lib/api/social';
import { mapEditorialArticleRow } from '@/lib/news/editorialStore';
import { buildSyndicationPackets, pushPostizDraft } from '@/lib/news/syndication';

const INTEGRATION_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
const ARTICLE_COLUMNS =
  'id,slug,title,subtitle,final_summary,final_body,key_takeaways,cited_sources,correlated_solutions,status,license,published_at,approved_at,human_editor_id';

/**
 * POST /api/news/editorial/syndicate { articleId, channel: 'press_packet' | 'postiz', integrationId? }
 * Strictly moderator-gated and limited to human-published articles.
 * Postiz syndication creates ONLY a Postiz draft (`type: "draft"`), never live outward posting.
 */
export async function POST(req: NextRequest) {
  const auth = await requireUser(req);
  if ('error' in auth) return auth.error;

  const body = await readJsonBody(req);
  const articleId = typeof body?.articleId === 'string' ? body.articleId.trim() : '';
  const channel = typeof body?.channel === 'string' ? body.channel.trim() : '';

  if (!UUID_RE.test(articleId) || (channel !== 'press_packet' && channel !== 'postiz')) {
    return NextResponse.json(
      { message: 'Valid articleId and channel (press_packet | postiz) are required' },
      { status: 400 },
    );
  }

  const integrationId = body?.integrationId;
  if (integrationId !== undefined && (typeof integrationId !== 'string' || !INTEGRATION_ID_RE.test(integrationId))) {
    return NextResponse.json({ message: 'integrationId is not valid' }, { status: 400 });
  }

  const client = createUserScopedClient(auth.accessToken);
  const { data: rawRow, error: fetchErr } = await client
    .from('news_editorial_articles')
    .select(ARTICLE_COLUMNS)
    .eq('id', articleId)
    .maybeSingle();

  if (fetchErr || !rawRow) {
    return NextResponse.json({ message: 'Published article not found' }, { status: 404 });
  }

  const article = mapEditorialArticleRow(rawRow as Parameters<typeof mapEditorialArticleRow>[0]);
  if (article.status !== 'published') {
    return NextResponse.json({ message: 'Only human-published articles can be syndicated' }, { status: 400 });
  }

  if (channel === 'press_packet') {
    const { error: logErr } = await client.rpc('record_article_syndication', {
      p_article_id: article.id,
      p_channel: 'press_packet',
      p_mode: 'packet_export',
      p_external_draft_id: null,
    });
    if (logErr) return rpcErrorResponse(logErr, 'record_article_syndication');
    const packets = buildSyndicationPackets(article, 'https://unitingthepeople.org');
    return NextResponse.json({ ok: true, mode: 'packet_export', packets });
  }

  const { data: isMod, error: modErr } = await client.rpc('is_moderator');
  if (modErr) return rpcErrorResponse(modErr, 'is_moderator');
  if (!isMod) {
    return NextResponse.json({ message: 'Moderator privileges required for syndication' }, { status: 403 });
  }

  const draftRes = await pushPostizDraft(article, {
    ...(integrationId ? { integrationId } : {}),
    baseUrl: 'https://unitingthepeople.org',
  });

  if (!draftRes.ok) {
    console.error('postiz draft failed', { error: draftRes.error });
    return NextResponse.json({ message: 'The Postiz draft could not be created' }, { status: 502 });
  }

  const { error: logErr } = await client.rpc('record_article_syndication', {
    p_article_id: article.id,
    p_channel: 'postiz',
    p_mode: 'draft',
    p_external_draft_id: draftRes.draftId,
  });
  if (logErr) return rpcErrorResponse(logErr, 'record_article_syndication');

  return NextResponse.json({ ok: true, mode: 'draft', draftId: draftRes.draftId });
}
