import { NextResponse } from 'next/server';
import { streamText, convertToModelMessages, type UIMessage } from 'ai';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { guardRequest } from '@/lib/edgeGuard';
import { requireUser } from '@/lib/supabaseAuth/requireUser';
import { ISSUES } from '@/lib/data';
import { getSeededIssueAnalysis } from '@/lib/civic/issueAnalysis';
import { sanitizePlainText } from '@/app/api/debate/sanitize';
import { ANON_DAILY_LIMIT, AUTH_DAILY_LIMIT, checkDailyQuota } from './quota';

const MAX_MESSAGES = 30;

async function resolveAuthenticatedUserId(req: Request): Promise<string | null> {
  try {
    const auth = await requireUser(req);
    return 'user' in auth ? auth.user.id : null;
  } catch {
    return null;
  }
}

function getClientIp(req: Request): string {
  const fwd = req.headers.get('x-forwarded-for');
  if (fwd) return fwd.split(',')[0].trim();
  return req.headers.get('x-real-ip')?.trim() || 'anonymous';
}

function getGeminiApiKey(): string | undefined {
  return process.env.GOOGLE_GENERATIVE_AI_API_KEY || process.env.GEMINI_API_KEY;
}

interface ChatContext {
  issueId?: string;
  billId?: string;
  title?: string;
  summary?: string;
  sources?: Array<{ name?: string; url?: string }>;
}

function buildSystemPrompt(ctx: ChatContext): string {
  const seeded = ctx.issueId ? ISSUES.find((i) => i.id === ctx.issueId) : undefined;
  const seededAnalysis = seeded ? getSeededIssueAnalysis(seeded) : null;

  const title = sanitizePlainText(ctx.title || seeded?.question || 'Civic Issue');
  const summary = sanitizePlainText(ctx.summary || seededAnalysis?.summary || '');
  const sources = (ctx.sources && ctx.sources.length > 0 ? ctx.sources : seededAnalysis?.sources ?? [])
    .slice(0, 8)
    .map((s) => `- ${sanitizePlainText(s.name || 'Source')}${s.url ? ` (${s.url})` : ''}`)
    .join('\n');

  return [
    'You are Civic Chat, a strictly nonpartisan civic research assistant for Uniting the People.',
    'Rules:',
    '1. Stay strictly grounded in the issue/bill context and cited sources below.',
    '2. Present balanced perspectives (for and against) without telling the user how to vote.',
    '3. If a fact is not in the provided context or established public record, say so clearly instead of guessing.',
    '4. Keep answers concise, clear, and accessible.',
    '',
    `Topic: ${title}`,
    summary ? `Context: ${summary}` : '',
    sources ? `Cited Sources:\n${sources}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export async function POST(req: Request) {
  const blocked = await guardRequest(req, 'chat');
  if (blocked) return blocked;

  const userId = await resolveAuthenticatedUserId(req);
  const isAuthenticated = userId !== null;
  const limit = isAuthenticated ? AUTH_DAILY_LIMIT : ANON_DAILY_LIMIT;
  const quotaKey = isAuthenticated ? `auth:${userId}` : `anon:${getClientIp(req)}`;
  const quota = checkDailyQuota(quotaKey, limit);
  if (!quota.allowed) {
    return NextResponse.json(
      {
        error: isAuthenticated
          ? 'Daily Civic Chat limit reached. Please try again tomorrow.'
          : 'Anonymous daily limit (10 messages/day) reached. Sign in for a higher limit.',
      },
      { status: 429, headers: { 'Retry-After': '3600' } },
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const payload = (body && typeof body === 'object' ? body : {}) as {
    messages?: unknown;
    context?: ChatContext;
  };

  if (!Array.isArray(payload.messages) || payload.messages.length === 0) {
    return NextResponse.json({ error: 'messages array is required' }, { status: 400 });
  }
  if (payload.messages.length > MAX_MESSAGES) {
    return NextResponse.json({ error: `Conversation exceeds ${MAX_MESSAGES} messages` }, { status: 400 });
  }

  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    return NextResponse.json(
      { error: 'Civic Chat is currently offline (AI provider key not configured).' },
      { status: 503 },
    );
  }

  const google = createGoogleGenerativeAI({ apiKey });
  const system = buildSystemPrompt(payload.context ?? {});
  const modelMessages = await convertToModelMessages(payload.messages as UIMessage[]);

  const result = streamText({
    model: google('gemini-2.5-flash'),
    system,
    messages: modelMessages,
    maxOutputTokens: 700,
  });

  return result.toUIMessageStreamResponse({
    headers: {
      'X-Chat-Remaining': String(quota.remaining),
    },
  });
}
