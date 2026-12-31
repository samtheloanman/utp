import { describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import { GET as getAvatar } from './avatar/route';
import { POST as postDebate } from './debate/route';

describe('/api/minds routes', () => {
  it('returns an SVG portrait medallion for any valid mind slug', async () => {
    const req = new NextRequest('http://localhost:3012/api/minds/avatar?slug=albert-einstein');
    const res = await getAvatar(req);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('image/svg+xml');
    const svg = await res.text();
    expect(svg).toContain('<svg');
    expect(svg).toContain('AE');
    expect(res.headers.get('content-security-policy')).toBe("default-src 'none'; sandbox");
  });

  it('returns 404 for an unknown or missing avatar slug', async () => {
    for (const query of ['?slug=nobody-here', '']) {
      const res = await getAvatar(new NextRequest(`http://localhost:3012/api/minds/avatar${query}`));
      expect(res.status).toBe(404);
    }
  });

  it.each(['null', '42', '"text"', 'true', '[]'])('rejects %s as a debate request body', async (body) => {
    const res = await postDebate(new NextRequest('http://localhost:3012/api/minds/debate', { method: 'POST', body }));
    expect(res.status).toBe(400);
  });

  it('rejects malformed debate requests with fewer than 2 minds and returns cited rounds for 2–4 minds', async () => {
    const badReq = new NextRequest('http://localhost:3012/api/minds/debate', {
      method: 'POST',
      body: JSON.stringify({ mindSlugs: ['nikola-tesla'] }),
      headers: { 'Content-Type': 'application/json' },
    });
    const badRes = await postDebate(badReq);
    expect(badRes.status).toBe(400);

    const okReq = new NextRequest('http://localhost:3012/api/minds/debate', {
      method: 'POST',
      body: JSON.stringify({
        topicId: 'ai-grid',
        mindSlugs: ['nikola-tesla', 'terence-tao', 'vaclav-smil'],
      }),
      headers: { 'Content-Type': 'application/json' },
    });
    const okRes = await postDebate(okReq);
    expect(okRes.status).toBe(200);
    const json = await okRes.json();
    expect(json.debate.participants).toHaveLength(3);
    expect(json.debate.rounds).toHaveLength(1);
    expect(json.debate.disclosure).toContain('AI Simulation Grounded in Published Works');
  });
});

describe('/api/minds/debate body validation', () => {
  it.each(['null', '42', '"text"'])('answers 400, not a crash, for the JSON body %s', async (body) => {
    const res = await postDebate(
      new NextRequest('http://localhost:3012/api/minds/debate', { method: 'POST', body }),
    );
    expect(res.status).toBe(400);
  });
});
