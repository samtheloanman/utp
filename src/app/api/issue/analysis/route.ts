import { NextResponse } from 'next/server';
import { generateText } from 'ai';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { ISSUES } from '@/lib/data';
import { guardRequest } from '@/lib/edgeGuard';
import { supabase } from '@/lib/supabase';
import {
  buildFallbackBallotAnalysis,
  getSeededIssueAnalysis,
  type IssueAnalysis,
} from '@/lib/civic/issueAnalysis';
import { sanitizePlainText } from '@/app/api/debate/sanitize';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function getGeminiApiKey(): string | undefined {
  return process.env.GOOGLE_GENERATIVE_AI_API_KEY || process.env.GEMINI_API_KEY;
}

function sanitizeAnalysis(raw: Partial<IssueAnalysis>, fallback: IssueAnalysis): IssueAnalysis {
  const cleanList = (arr: unknown, max = 6): string[] =>
    Array.isArray(arr)
      ? arr
          .map((item) => sanitizePlainText(String(item ?? '')).trim())
          .filter(Boolean)
          .slice(0, max)
      : [];

  const cleanArgs = (arr: unknown) =>
    Array.isArray(arr)
      ? arr
          .map((item) => {
            const obj = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
            const t = sanitizePlainText(String(obj.t ?? '')).trim();
            const cite = sanitizePlainText(String(obj.cite ?? '')).trim();
            const url = typeof obj.url === 'string' && /^https?:\/\//i.test(obj.url) ? obj.url : undefined;
            return t ? { t, cite: cite || 'Primary record', url } : null;
          })
          .filter((x): x is NonNullable<typeof x> => x !== null)
          .slice(0, 5)
      : [];

  const biasRaw = (raw.biasCheck && typeof raw.biasCheck === 'object' ? raw.biasCheck : {}) as Record<string, unknown>;
  const keyPoints = cleanList(raw.keyPoints, 5);
  const watchouts = cleanList(biasRaw.watchouts, 4);
  const argsFor = cleanArgs(raw.argsFor);
  const argsAgainst = cleanArgs(raw.argsAgainst);

  return {
    summary: sanitizePlainText(String(raw.summary ?? '')).trim() || fallback.summary,
    keyPoints: keyPoints.length > 0 ? keyPoints : fallback.keyPoints,
    biasCheck: {
      framing: sanitizePlainText(String(biasRaw.framing ?? '')).trim() || fallback.biasCheck.framing,
      neutralSummary:
        sanitizePlainText(String(biasRaw.neutralSummary ?? '')).trim() || fallback.biasCheck.neutralSummary,
      watchouts: watchouts.length > 0 ? watchouts : fallback.biasCheck.watchouts,
    },
    argsFor: argsFor.length > 0 ? argsFor : fallback.argsFor,
    argsAgainst: argsAgainst.length > 0 ? argsAgainst : fallback.argsAgainst,
    sources: fallback.sources,
    confidence: typeof raw.confidence === 'number' && raw.confidence >= 0 && raw.confidence <= 1
      ? raw.confidence
      : fallback.confidence,
    generatedAt: new Date().toISOString(),
    isSeeded: false,
  };
}

interface StoredProposal {
  title: string;
  description: string | null;
  source_url: string | null;
  ai_analysis: unknown;
}

function serviceClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return url && key ? createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }) : null;
}

/** Reads with the public key, so drafts and rejected proposals stay hidden here too. */
async function loadPublicProposal(id: string): Promise<StoredProposal | null> {
  const { data, error } = await supabase
    .from('civic_proposals')
    .select('title, description, source_url, ai_analysis')
    .eq('id', id)
    .maybeSingle<StoredProposal>();
  if (error) console.error('load proposal for analysis failed', { id, code: error.code });
  return data;
}

/** Fills in a missing shared analysis. An existing one is never replaced from this public route. */
async function saveFirstAnalysis(db: SupabaseClient, id: string, analysis: IssueAnalysis): Promise<void> {
  const { error } = await db
    .from('civic_proposals')
    .update({ ai_analysis: analysis })
    .eq('id', id)
    .is('ai_analysis', null);
  if (error) console.error('save analysis failed', { id, code: error.code });
}

export async function POST(req: Request) {
  const blocked = await guardRequest(req, 'chat');
  if (blocked) return blocked;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const payload = (body && typeof body === 'object' ? body : {}) as {
    issueId?: unknown;
    title?: unknown;
    description?: unknown;
    sourceUrl?: unknown;
    refresh?: unknown;
  };

  const issueId = typeof payload.issueId === 'string' ? payload.issueId.trim() : '';
  // For a stored proposal, its own text is used and the caller's is ignored.
  const db = UUID_RE.test(issueId) ? serviceClient() : null;
  const stored = db ? await loadPublicProposal(issueId) : null;
  const text = stored
    ? { title: stored.title, description: stored.description, sourceUrl: stored.source_url }
    : payload;
  const title = typeof text.title === 'string' ? text.title.trim() : '';
  const description = typeof text.description === 'string' ? text.description.trim() : '';
  const sourceUrl = typeof text.sourceUrl === 'string' ? text.sourceUrl.trim() : '';
  const refresh = payload.refresh === true;

  const seededIssue = issueId ? ISSUES.find((i) => i.id === issueId) : undefined;
  const fallback = seededIssue
    ? getSeededIssueAnalysis(seededIssue)
    : buildFallbackBallotAnalysis(title || issueId || 'Civic Proposal', description, sourceUrl || null);

  if (!issueId && !title) {
    return NextResponse.json({ error: 'issueId or title is required' }, { status: 400 });
  }

  if (seededIssue && !refresh) {
    return NextResponse.json({ analysis: fallback, source: 'seeded' });
  }

  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    return NextResponse.json({ analysis: fallback, source: 'fallback' });
  }

  try {
    const google = createGoogleGenerativeAI({ apiKey });
    const prompt = [
      'You are a strictly nonpartisan civic analyst for Uniting the People.',
      'Return ONLY valid JSON matching this schema (no markdown fences):',
      '{"summary":"string","keyPoints":["string"],"biasCheck":{"framing":"string","neutralSummary":"string","watchouts":["string"]},"argsFor":[{"t":"string","cite":"string"}],"argsAgainst":[{"t":"string","cite":"string"}],"confidence":0.8}',
      `Topic: ${title || seededIssue?.question || issueId}`,
      description ? `Context: ${description}` : '',
      'Never fabricate specific bill numbers or quotes. Cite general institutional bodies only when factual.',
    ]
      .filter(Boolean)
      .join('\n');

    const { text } = await generateText({
      model: google('gemini-2.5-flash'),
      prompt,
      maxOutputTokens: 900,
    });

    const jsonText = text.replace(/^```json\s*/i, '').replace(/```\s*$/i, '').trim();
    const parsed = JSON.parse(jsonText) as Partial<IssueAnalysis>;
    const analysis = sanitizeAnalysis(parsed, fallback);

    if (db && stored && !stored.ai_analysis) await saveFirstAnalysis(db, issueId, analysis);

    return NextResponse.json({ analysis, source: 'ai' });
  } catch {
    return NextResponse.json({ analysis: fallback, source: 'fallback' });
  }
}
