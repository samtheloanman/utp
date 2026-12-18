import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const mockFrom = vi.fn();
const mockRpc = vi.fn();
const mockReadOnChainAnchor = vi.fn();

vi.mock('@/lib/supabase', () => ({
  supabase: {
    from: (...args: unknown[]) => mockFrom(...args),
    rpc: (...args: unknown[]) => mockRpc(...args),
  },
}));

vi.mock('@/lib/voteAnchor', async () => {
  const actual = await vi.importActual<typeof import('@/lib/voteAnchor')>('@/lib/voteAnchor');
  return {
    ...actual,
    readOnChainAnchor: (...args: unknown[]) => mockReadOnChainAnchor(...args),
  };
});

import { computeTallyHash } from '@/lib/voteAnchor';
import { GET } from './route';

const VALID_UUID = '11111111-2222-3333-4444-555555555555';

describe('GET /api/verify', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockReadOnChainAnchor.mockResolvedValue({
      configured: false,
      contractAddress: null,
      ballotIdBytes32: `0x${'00'.repeat(32)}`,
      latestEpoch: 0,
      anchor: null,
      rpcError: null,
    });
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

  it('wires live on-chain epoch read and vote_anchors receipt into anchor payload', async () => {
    const headHex = `0x${'ab'.repeat(32)}`;
    const txHash = `0x${'cd'.repeat(32)}`;
    const contractAddr = '0x6aC26Fe5F1e5802203431366E0F9F8e39026e703';

    mockFrom.mockImplementation((table: string) => {
      if (table === 'civic_proposals') {
        return {
          select: () => ({
            eq: () => ({
              neq: () => ({
                maybeSingle: async () => ({
                  data: {
                    id: VALID_UUID,
                    title: 'Anchored Ballot',
                    category: 'civic',
                    status: 'active',
                    head_hash: `\\x${'ab'.repeat(32)}`,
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
      if (table === 'vote_anchors') {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                order: () => ({
                  limit: () => ({
                    maybeSingle: async () => ({
                      data: {
                        epoch: 2,
                        tx_hash: txHash,
                        block_number: 8400123,
                        anchored_at: '2026-12-18T10:00:00.000Z',
                      },
                      error: null,
                    }),
                  }),
                }),
              }),
            }),
          }),
        };
      }
      return {
        select: () => ({
          eq: async () => ({
            data: [{ id: 'opt-1', option_key: 'for', option_text: 'For', vote_count: 17 }],
            error: null,
          }),
        }),
      };
    });

    const expectedTallyHash = computeTallyHash(VALID_UUID, [{ option_key: 'for', vote_count: 17 }]);

    mockRpc.mockResolvedValue({ data: true, error: null });
    mockReadOnChainAnchor.mockResolvedValue({
      configured: true,
      contractAddress: contractAddr,
      ballotIdBytes32: `0x${'11'.repeat(32)}`,
      latestEpoch: 2,
      anchor: {
        epoch: 2,
        billContentHash: `0x${'00'.repeat(32)}`,
        headHash: headHex,
        tallyHash: expectedTallyHash,
        merkleRoot: `0x${'33'.repeat(32)}`,
        voteCount: 17,
        anchoredAt: 1797588000,
        anchoredAtIso: '2026-12-18T10:00:00.000Z',
      },
      rpcError: null,
    });

    const res = await GET(new NextRequest(`http://localhost/api/verify?ballotId=${VALID_UUID}`));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.anchor.status).toBe('anchored');
    expect(body.anchor.latestEpoch).toBe(2);
    expect(body.anchor.matchesCurrentHead).toBe(true);
    expect(body.anchor.matchesCurrentVoteCount).toBe(true);
    expect(body.anchor.matchesCurrentTally).toBe(true);
    expect(body.anchor.ledgerComparison).toBe('matches');
    expect(body.anchor.onChain.headHash).toBe(headHex);
    expect(body.anchor.latestReceipt).toMatchObject({
      epoch: 2,
      txHash,
      blockNumber: 8400123,
    });
  });

  it('flags ledgerComparison as mismatch when off-chain vote count regresses below on-chain anchor', async () => {
    const headHex = `0x${'cd'.repeat(32)}`;
    mockFrom.mockImplementation((table: string) => {
      if (table === 'civic_proposals') {
        return {
          select: () => ({
            eq: () => ({
              neq: () => ({
                maybeSingle: async () => ({
                  data: {
                    id: VALID_UUID,
                    title: 'Tampered Ballot',
                    category: 'civic',
                    status: 'active',
                    head_hash: `\\x${'ef'.repeat(32)}`,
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
            data: [{ id: 'opt-1', option_key: 'for', option_text: 'For', vote_count: 5 }],
            error: null,
          }),
        }),
      };
    });

    mockRpc.mockResolvedValue({ data: true, error: null });
    mockReadOnChainAnchor.mockResolvedValue({
      configured: true,
      contractAddress: '0x6aC26Fe5F1e5802203431366E0F9F8e39026e703',
      ballotIdBytes32: `0x${'11'.repeat(32)}`,
      latestEpoch: 1,
      anchor: {
        epoch: 1,
        billContentHash: `0x${'00'.repeat(32)}`,
        headHash: headHex,
        tallyHash: `0x${'22'.repeat(32)}`,
        merkleRoot: `0x${'33'.repeat(32)}`,
        voteCount: 20,
        anchoredAt: 1797588000,
        anchoredAtIso: '2026-12-18T10:00:00.000Z',
      },
      rpcError: null,
    });

    const res = await GET(new NextRequest(`http://localhost/api/verify?ballotId=${VALID_UUID}`));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.anchor.status).toBe('anchored');
    expect(body.anchor.ledgerComparison).toBe('mismatch');
  });

  it('degrades gracefully when on-chain RPC fails', async () => {
    mockFrom.mockImplementation((table: string) => {
      if (table === 'civic_proposals') {
        return {
          select: () => ({
            eq: () => ({
              neq: () => ({
                maybeSingle: async () => ({
                  data: {
                    id: VALID_UUID,
                    title: 'RPC Fail Ballot',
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

    mockRpc.mockResolvedValue({ data: true, error: null });
    mockReadOnChainAnchor.mockResolvedValue({
      configured: true,
      contractAddress: '0x6aC26Fe5F1e5802203431366E0F9F8e39026e703',
      ballotIdBytes32: `0x${'11'.repeat(32)}`,
      latestEpoch: 0,
      anchor: null,
      rpcError: 'ETIMEDOUT',
    });

    const res = await GET(new NextRequest(`http://localhost/api/verify?ballotId=${VALID_UUID}`));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.verification.chainValid).toBe(true);
    expect(body.anchor.status).toBe('rpc_error');
    expect(body.anchor.rpcError).toBe('ETIMEDOUT');
  });
});
