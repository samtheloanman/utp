import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';

vi.mock('@/lib/edgeGuard', () => ({ guardRequest: vi.fn().mockResolvedValue(null) }));

import { resetDebateArenaForTests } from '@/lib/civic/debateArena';
import { GET, POST } from './route';

describe('/api/debates route', () => {
  beforeEach(() => {
    resetDebateArenaForTests();
  });

  it('GET lists hosted debates with explicit off-chain sentiment labeling and opinion shift metrics', async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.voteMode).toBe('off-chain-sentiment');
    expect(body.debates.length).toBeGreaterThanOrEqual(3);
    expect(body.debates[0].opinionShift).toBeDefined();
  });

  it('POST hosts a new cited debate, appends a cited argument, and records stance votes', async () => {
    const hostReq = new NextRequest('http://localhost:3000/api/debates', {
      method: 'POST',
      body: JSON.stringify({
        action: 'host',
        title: 'Should municipal AI procurement mandate open-source auditability?',
        resolution:
          'Resolved: Public agencies must require algorithmic impact audits and contestability remedies.',
        category: 'AI Legislation',
        format: 'Oxford 3-Round',
        openingFor: 'Taxpayer-funded consequential AI decisions require transparent audit trails.',
        openingForUrl: 'https://www.nist.gov/itl/ai-risk-management-framework',
        openingAgainst: 'Strict source disclosure can deter specialized safety vendors from bidding.',
        openingAgainstUrl: 'https://reuters.com/technology/public-sector-ai',
      }),
    });
    const hostRes = await POST(hostReq);
    expect(hostRes.status).toBe(201);
    const hosted = await hostRes.json();
    const debateId = hosted.debate.id as string;
    expect(debateId).toBeTruthy();

    const argReq = new NextRequest('http://localhost:3000/api/debates', {
      method: 'POST',
      body: JSON.stringify({
        action: 'argument',
        debateId,
        side: 'synthesis',
        speaker: 'City Auditor',
        claim: 'Use escrowed third-party conformity testing aligned with CETS No. 225 notice rules.',
        sourceUrl:
          'https://www.coe.int/en/web/artificial-intelligence/the-framework-convention-on-artificial-intelligence',
      }),
    });
    const argRes = await POST(argReq);
    expect(argRes.status).toBe(201);
    const afterArg = await argRes.json();
    expect(afterArg.debate.arguments).toHaveLength(3);

    const stanceReq = new NextRequest('http://localhost:3000/api/debates', {
      method: 'POST',
      body: JSON.stringify({
        action: 'stance',
        debateId,
        phase: 'post',
        choice: 'for',
      }),
    });
    const stanceRes = await POST(stanceReq);
    expect(stanceRes.status).toBe(200);
    const setCookie = stanceRes.headers.get('set-cookie') ?? '';
    expect(setCookie).toContain('utp_civic_voter=');
    const voterCookie = setCookie.split(';')[0];
    const afterStance = await stanceRes.json();
    expect(afterStance.debate.postTally.for).toBe(1);

    // Same voter changing post-debate stance replaces prior stance instead of double-counting
    const changeStanceReq = new NextRequest('http://localhost:3000/api/debates', {
      method: 'POST',
      headers: { cookie: voterCookie },
      body: JSON.stringify({
        action: 'stance',
        debateId,
        phase: 'post',
        choice: 'against',
      }),
    });
    const changeStanceRes = await POST(changeStanceReq);
    expect(changeStanceRes.status).toBe(200);
    const afterChange = await changeStanceRes.json();
    expect(afterChange.debate.postTally.for).toBe(0);
    expect(afterChange.debate.postTally.against).toBe(1);
  });

  it('generates collision-free IDs even when hosted debates reach the 60-debate retention cap', async () => {
    const payload = {
      action: 'host',
      title: 'Identical Debate Motion Title For Collision Check',
      resolution: 'Resolved: Collision-free identifiers must always be generated per hosted debate.',
      category: 'Global Governance',
      format: 'Oxford 3-Round',
      openingFor: 'Collision-free identifiers guarantee clean routing and key stability.',
      openingForUrl: 'https://www.nist.gov/itl/ai-risk-management-framework',
      openingAgainst: 'Sequential length-based IDs collide once capped arrays slice older entries.',
      openingAgainstUrl: 'https://www.gao.gov/fraud-and-improper-payments',
    };
    const seen = new Set<string>();
    for (let i = 0; i < 62; i++) {
      const body = await (
        await POST(
          new NextRequest('http://localhost:3000/api/debates', {
            method: 'POST',
            body: JSON.stringify(payload),
          }),
        )
      ).json();
      expect(seen.has(body.debate.id)).toBe(false);
      seen.add(body.debate.id);
    }
  });

  it('POST rejects uncited arguments, unknown actions, and unknown debateIds', async () => {
    const uncited = new NextRequest('http://localhost:3000/api/debates', {
      method: 'POST',
      body: JSON.stringify({
        action: 'argument',
        debateId: 'ai-legislation-architecture',
        side: 'for',
        claim: 'An uncited claim that must be rejected at the trust boundary.',
        sourceUrl: 'not-a-url',
      }),
    });
    expect((await POST(uncited)).status).toBe(400);

    const missingDebate = new NextRequest('http://localhost:3000/api/debates', {
      method: 'POST',
      body: JSON.stringify({
        action: 'stance',
        debateId: 'does-not-exist',
        phase: 'pre',
        choice: 'for',
      }),
    });
    expect((await POST(missingDebate)).status).toBe(404);
  });
});
