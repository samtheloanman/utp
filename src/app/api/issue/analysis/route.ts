import { NextResponse } from 'next/server';
import { generateText } from 'ai';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { createClient } from '@supabase/supabase-js';
import { ISSUES } from '@/lib/data';
import { guardRequest } from '@/lib/edgeGuard';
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
  const title = typeof payload.title === 'string' ? payload.title.trim() : '';
  const description = typeof payload.description === 'string' ? payload.description.trim() : '';
  const sourceUrl = typeof payload.sourceUrl === 'string' ? payload.sourceUrl.trim() : '';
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

    // Best-effort cache write for live UUID proposals when service role is configured
    if (
      UUID_RE.test(issueId) &&
      process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.SUPABASE_SERVICE_ROLE_KEY
    ) {
      try {
        const admin = createClient(
          process.env.NEXT_PUBLIC_SUPABASE_URL,
          process.env.SUPABASE_SERVICE_ROLE_KEY,
          { auth: { persistSession: false, autoRefreshToken: false } },
        );
        await admin.from('civic_proposals').update({ ai_analysis: analysis }).eq('id', issueId);
      } catch {
        // Non-fatal cache write failure
      }
    }

    return NextResponse.json({ analysis, source: 'ai' });
  } catch {
    return NextResponse.json({ analysis: fallback, source: 'fallback' });
  }
}
