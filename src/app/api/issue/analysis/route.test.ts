import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('@/lib/edgeGuard', () => ({
  guardRequest: vi.fn().mockResolvedValue(null),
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
