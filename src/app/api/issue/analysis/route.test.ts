import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/lib/edgeGuard', () => ({
  guardRequest: vi.fn().mockResolvedValue(null),
}));

const generateText = vi.hoisted(() => vi.fn());
const db = vi.hoisted(() => ({ row: null as Record<string, unknown> | null, updates: [] as unknown[] }));
vi.mock('ai', () => ({ generateText }));
vi.mock('@ai-sdk/google', () => ({ createGoogleGenerativeAI: () => () => 'model' }));
vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: db.row, error: null }) }) }) }),
  },
}));
// The service client can only write. Reading with it would bypass row security and expose drafts.
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    from: () => ({
      update: (values: unknown) => ({
        eq: () => ({
          is: async () => {
            db.updates.push(values);
            return { error: null };
          },
        }),
      }),
    }),
  }),
}));

import { POST } from './route';

function makeReq(body: unknown) {
  return new Request('https://utp.test/api/issue/analysis', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('POST /api/issue/analysis', () => {
  beforeEach(() => {
    delete process.env.GOOGLE_GENERATIVE_AI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    vi.unstubAllEnvs();
    db.row = null;
    db.updates = [];
    generateText.mockReset();
  });

  describe('shared analysis of a stored proposal', () => {
    const issueId = '550e8400-e29b-41d4-a716-446655440000';
    const forged = { issueId, title: 'Forged title', description: 'Forged text', sourceUrl: 'https://evil.example', refresh: true };

    beforeEach(() => {
      vi.stubEnv('GEMINI_API_KEY', 'test');
      vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://localhost');
      vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', 'test');
      generateText.mockResolvedValue({ text: '{"summary":"AI summary"}' });
    });

    it('is written from the stored text, never from the caller', async () => {
      db.row = { title: 'Real title', description: 'Real text', source_url: 'https://real.example', ai_analysis: null };
      expect((await POST(makeReq(forged))).status).toBe(200);
      expect(generateText.mock.calls[0][0].prompt).toContain('Real title');
      expect(generateText.mock.calls[0][0].prompt).not.toContain('Forged');
      expect(db.updates).toHaveLength(1);
      expect(JSON.stringify(db.updates)).not.toMatch(/Forged|evil\.example/);
    });

    it('is not replaced once it exists, and nothing is written for an unknown or hidden proposal', async () => {
      db.row = { title: 'Real title', description: null, source_url: null, ai_analysis: { summary: 'kept' } };
      await POST(makeReq(forged));
      db.row = null;
      await POST(makeReq(forged));
      expect(db.updates).toEqual([]);
    });
  });

  it('returns 400 when neither issueId nor title is provided', async () => {
    const res = await POST(makeReq({}));
    expect(res.status).toBe(400);
  });

  it('returns pre-seeded analysis immediately for priority issues', async () => {
    const res = await POST(makeReq({ issueId: 'global-plastics' }));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.source).toBe('seeded');
    expect(json.analysis.keyPoints.length).toBeGreaterThan(0);
    expect(json.analysis.biasCheck.framing).toBeTruthy();
    expect(json.analysis.sources[0].url).toMatch(/^https:\/\//);
  });

  it('returns grounded fallback for new proposals when AI key is absent', async () => {
    const res = await POST(makeReq({ title: 'Expand local library hours', refresh: true }));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.source).toBe('fallback');
    expect(json.analysis.summary).toContain('Expand local library hours');
  });
});
