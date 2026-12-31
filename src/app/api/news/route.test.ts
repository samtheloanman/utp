import { describe, expect, it, vi, afterEach } from 'vitest';
import { NextRequest } from 'next/server';
import { GET } from './route';

describe('GET /api/news timeout guard', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    delete process.env.NEWSDATA_API_KEY;
  });

  it('passes an AbortSignal timeout to upstream fetches and degrades cleanly on timeout', async () => {
    const signals: Array<AbortSignal | null | undefined> = [];
    vi.spyOn(globalThis, 'fetch').mockImplementation((async (_input: RequestInfo | URL, init?: RequestInit) => {
      signals.push(init?.signal);
      throw new DOMException('The operation was aborted due to timeout', 'TimeoutError');
    }) as typeof fetch);

    process.env.NEWSDATA_API_KEY = 'test-key';
    const req = new NextRequest('http://localhost:3010/api/news?q=civic&source=all');
    const res = await GET(req);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.articles).toEqual([]);
    expect(signals.length).toBe(2);
    expect(signals[0]).toBeInstanceOf(AbortSignal);
    expect(signals[1]).toBeInstanceOf(AbortSignal);
  });
});
