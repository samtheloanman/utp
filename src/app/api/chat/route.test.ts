import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const mockGuardRequest = vi.fn();
const mockRequireUser = vi.fn();

vi.mock('@/lib/edgeGuard', () => ({
  guardRequest: (...args: unknown[]) => mockGuardRequest(...args),
}));

vi.mock('@/lib/supabaseAuth/requireUser', () => ({
  requireUser: (...args: unknown[]) => mockRequireUser(...args),
}));

import { POST } from './route';
import { resetChatQuotaForTests } from './quota';

function makeChatReq(body: unknown, headers: Record<string, string> = {}) {
  return new Request('https://utp.test/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '203.0.113.10', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

describe('POST /api/chat', () => {
  const origGoogle = process.env.GOOGLE_GENERATIVE_AI_API_KEY;
  const origGemini = process.env.GEMINI_API_KEY;

  beforeEach(() => {
    vi.clearAllMocks();
    resetChatQuotaForTests();
    mockGuardRequest.mockResolvedValue(null);
    mockRequireUser.mockResolvedValue({ error: new Response('Unauthorized', { status: 401 }) });
    delete process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    delete process.env.GEMINI_API_KEY;
  });

  afterEach(() => {
    if (origGoogle !== undefined) process.env.GOOGLE_GENERATIVE_AI_API_KEY = origGoogle;
    if (origGemini !== undefined) process.env.GEMINI_API_KEY = origGemini;
  });

  it('rejects malformed JSON and empty messages with 400', async () => {
    expect((await POST(makeChatReq('{bad-json'))).status).toBe(400);
    expect((await POST(makeChatReq({ messages: [] }))).status).toBe(400);
  });

  it('returns 503 cleanly when Gemini API key is not configured', async () => {
    const res = await POST(
      makeChatReq({
        messages: [{ id: '1', role: 'user', parts: [{ type: 'text', text: 'Summarize this' }] }],
        context: { issueId: 'global-plastics', title: 'Plastics treaty' },
      }),
    );
    expect(res.status).toBe(503);
    const json = await res.json();
    expect(json.error).toContain('offline');
  });

  it('enforces 10 messages/day limit for anonymous visitors', async () => {
    const payload = {
      messages: [{ id: '1', role: 'user', parts: [{ type: 'text', text: 'Hi' }] }],
    };
    for (let i = 0; i < 10; i++) {
      const res = await POST(makeChatReq(payload, { 'x-forwarded-for': '198.51.100.5' }));
      expect(res.status).toBe(503); // passed quota, hit missing-key 503
    }
    const blocked = await POST(makeChatReq(payload, { 'x-forwarded-for': '198.51.100.5' }));
    expect(blocked.status).toBe(429);
  });

  it('does not allow forged Authorization headers to bypass the 10/day anonymous limit', async () => {
    const payload = {
      messages: [{ id: '1', role: 'user', parts: [{ type: 'text', text: 'Hi' }] }],
    };
    const forgedHeaders = {
      'x-forwarded-for': '198.51.100.9',
      authorization: 'Bearer forged-fake-token-1234567890',
    };
    for (let i = 0; i < 10; i++) {
      const res = await POST(makeChatReq(payload, forgedHeaders));
      expect(res.status).toBe(503);
    }
    const blocked = await POST(makeChatReq(payload, forgedHeaders));
    expect(blocked.status).toBe(429);
  });

  it('allows higher daily limit for verified signed-in users', async () => {
    mockRequireUser.mockResolvedValue({ user: { id: 'user-verified-1' }, accessToken: 'valid-jwt' });
    const payload = {
      messages: [{ id: '1', role: 'user', parts: [{ type: 'text', text: 'Hi' }] }],
    };
    for (let i = 0; i < 12; i++) {
      const res = await POST(makeChatReq(payload));
      expect(res.status).toBe(503); // still allowed past 10
    }
  });
});
