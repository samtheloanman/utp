import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const mockFrom = vi.fn();
const mockRpc = vi.fn();

vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: (...args: unknown[]) => mockFrom(...args),
    rpc: (...args: unknown[]) => mockRpc(...args),
  },
}));

import { GET } from './route';

const VALID_UUID = '11111111-2222-3333-4444-555555555555';

describe('GET /api/verify', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 400 when ballotId is missing or not a valid UUID', async () => {
    const res1 = await GET(new NextRequest('http://localhost/api/verify'));
    expect(res1.status).toBe(400);

    const res2 = await GET(new NextRequest('http://localhost/api/verify?ballotId=not-a-uuid'));
    expect(res2.status).toBe(400);
  });

  it('returns 404 when ballot does not exist', async () => {
    mockFrom.mockReturnValue({
      select: () => ({
        eq: () => ({
          neq: () => ({
            maybeSingle: async () => ({ data: null, error: null }),
          }),
        }),
      }),
    });

    const res = await GET(new NextRequest(`http://localhost/api/verify?ballotId=${VALID_UUID}`));
    expect(res.status).toBe(404);
  });

  it('returns 200 with chainValid, talliesValid, normalized headHash, and options', async () => {
    mockFrom.mockImplementation((table: string) => {
      if (table === 'civic_proposals') {
        return {
          select: () => ({
            eq: () => ({
              neq: () => ({
                maybeSingle: async () => ({
                  data: {
                    id: VALID_UUID,
                    title: 'AI Safety Audit',
                    category: 'technology',
                    status: 'active',
                    head_hash: '\\xabcdef1234',
                    created_at: '2026-12-01T00:00:00Z',
                    closes_at: null,
                  },
                  error: null,
                }),
              }),
            }),
          }),
        };
      }
      return {
        select: () => ({
          eq: async () => ({
            data: [
              { id: 'opt-1', option_key: 'yes', option_text: 'Yes', vote_count: 12 },
              { id: 'opt-2', option_key: 'no', option_text: 'No', vote_count: 5 },
            ],
            error: null,
          }),
        }),
      };
    });

    mockRpc.mockImplementation(async (fn: string) => {
      if (fn === 'verify_ballot_chain') return { data: true, error: null };
      if (fn === 'verify_tallies') return { data: true, error: null };
      return { data: null, error: null };
    });

    const res = await GET(new NextRequest(`http://localhost/api/verify?ballotId=${VALID_UUID}`));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.verification.chainValid).toBe(true);
    expect(body.verification.talliesValid).toBe(true);
    expect(body.verification.headHash).toBe('0xabcdef1234');
    expect(body.verification.totalVotes).toBe(17);
    expect(body.anchor.contractName).toBe('VoteAnchor');
  });

  it('returns 500 when verification RPC fails', async () => {
    mockFrom.mockImplementation((table: string) => {
      if (table === 'civic_proposals') {
        return {
          select: () => ({
            eq: () => ({
              neq: () => ({
                maybeSingle: async () => ({
                  data: {
                    id: VALID_UUID,
                    title: 'Test',
                    category: 'civic',
                    status: 'active',
                    head_hash: null,
                    created_at: '2026-12-01T00:00:00Z',
                    closes_at: null,
                  },
                  error: null,
                }),
              }),
            }),
          }),
        };
      }
      return {
        select: () => ({
          eq: async () => ({ data: [], error: null }),
        }),
      };
    });

    mockRpc.mockResolvedValue({ data: null, error: { code: 'P0001' } });

    const res = await GET(new NextRequest(`http://localhost/api/verify?ballotId=${VALID_UUID}`));
    expect(res.status).toBe(500);
  });

  it('returns 500 when options query fails even if RPCs succeed', async () => {
    mockFrom.mockImplementation((table: string) => {
      if (table === 'civic_proposals') {
        return {
          select: () => ({
            eq: () => ({
              neq: () => ({
                maybeSingle: async () => ({
                  data: {
                    id: VALID_UUID,
                    title: 'Test',
                    category: 'civic',
                    status: 'active',
                    head_hash: null,
                    created_at: '2026-12-01T00:00:00Z',
                    closes_at: null,
                  },
                  error: null,
                }),
              }),
            }),
          }),
        };
      }
      return {
        select: () => ({
          eq: async () => ({ data: null, error: { code: '57014', message: 'timeout' } }),
        }),
      };
    });

    mockRpc.mockResolvedValue({ data: true, error: null });

    const res = await GET(new NextRequest(`http://localhost/api/verify?ballotId=${VALID_UUID}`));
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.error).toBe('Failed to load ballot tallies');
  });
});
