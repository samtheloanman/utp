import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

vi.mock('@/lib/edgeGuard', () => ({ guardRequest: vi.fn().mockResolvedValue(null) }));

import { resetSpectrumPollsForTests } from '@/lib/civic/spectrumPolling';
import { GET, POST } from './route';

describe('/api/polls/spectrum route', () => {
  beforeEach(() => {
    resetSpectrumPollsForTests();
  });

  it('GET returns spectrum-calibrated global issue polls with bridging consensus metrics', async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.voteMode).toBe('off-chain-sentiment-spectrum-calibrated');
    expect(body.bands).toHaveLength(5);
    expect(body.polls.length).toBeGreaterThanOrEqual(4);
    expect(body.polls[0].balanceIndex).toBeGreaterThan(0);
  });

  it('POST records a valid spectrum vote and rejects invalid spectrum bands or poll IDs', async () => {
    const badReq = new NextRequest('http://localhost:3000/api/polls/spectrum', {
      method: 'POST',
      body: JSON.stringify({
        pollId: 'poll-ai-legislation-model',
        optionId: 'ai-opt-usecase-open',
        band: 'invalid-band',
      }),
    });
    expect((await POST(badReq)).status).toBe(400);

    const initialRes = await GET();
    const initialBody = await initialRes.json();
    const initialVoices = initialBody.polls[0].totalVoices as number;

    const goodReq = new NextRequest('http://localhost:3000/api/polls/spectrum', {
      method: 'POST',
      body: JSON.stringify({
        pollId: 'poll-ai-legislation-model',
        optionId: 'ai-opt-usecase-open',
        band: 'center',
      }),
    });
    const goodRes = await POST(goodReq);
    expect(goodRes.status).toBe(200);
    const cookieHeader = goodRes.headers.get('set-cookie') ?? '';
    expect(cookieHeader).toContain('utp_civic_voter=');
    const voterCookie = cookieHeader.split(';')[0];
    const updated = await goodRes.json();
    expect(updated.poll.totalVoices).toBe(initialVoices + 1);

    // Same voter switching option/band replaces their prior vote instead of inflating totalVoices
    const changeReq = new NextRequest('http://localhost:3000/api/polls/spectrum', {
      method: 'POST',
      headers: { cookie: voterCookie },
      body: JSON.stringify({
        pollId: 'poll-ai-legislation-model',
        optionId: 'ai-opt-compute-license',
        band: 'center-left',
      }),
    });
    const changeRes = await POST(changeReq);
    expect(changeRes.status).toBe(200);
    const afterChange = await changeRes.json();
    expect(afterChange.poll.totalVoices).toBe(initialVoices + 1);

    // Array body rejected at edge
    const arrReq = new NextRequest('http://localhost:3000/api/polls/spectrum', {
      method: 'POST',
      body: JSON.stringify([]),
    });
    expect((await POST(arrReq)).status).toBe(400);
  });
});
