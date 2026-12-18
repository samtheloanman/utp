import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const mockFrom = vi.fn();
const mockRpc = vi.fn();
const mockReadOnChainAnchor = vi.fn();
const mockReadOnChainReceipt = vi.fn();
const mockWriteOnChainAnchor = vi.fn();

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    from: (...args: unknown[]) => mockFrom(...args),
    rpc: (...args: unknown[]) => mockRpc(...args),
  }),
}));

vi.mock('@/lib/voteAnchor', async () => {
  const actual = await vi.importActual<typeof import('@/lib/voteAnchor')>('@/lib/voteAnchor');
  return {
    ...actual,
    readOnChainAnchor: (...args: unknown[]) => mockReadOnChainAnchor(...args),
    readOnChainReceipt: (...args: unknown[]) => mockReadOnChainReceipt(...args),
    writeOnChainAnchor: (...args: unknown[]) => mockWriteOnChainAnchor(...args),
  };
});

import { computeMerkleRoot, computeTallyHash } from '@/lib/voteAnchor';
import { GET, POST } from './route';

const BALLOT_ID = '11111111-2222-3333-4444-555555555555';
const CONTRACT_ADDR = '0x6aC26Fe5F1e5802203431366E0F9F8e39026e703';
const HEAD_HEX = `0x${'ab'.repeat(32)}` as const;
const TX_HASH = `0x${'12'.repeat(32)}` as const;

describe('GET/POST /api/anchor', () => {
  const savedEnv = { ...process.env };

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.CRON_SECRET = 'test-cron-secret';
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-key';
    process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
    process.env.NEXT_PUBLIC_VOTE_ANCHOR_ADDRESS = CONTRACT_ADDR;
    process.env.VOTE_ANCHOR_PRIVATE_KEY = `0x${'11'.repeat(32)}`;
  });

  afterEach(() => {
    process.env = { ...savedEnv };
  });

  it('returns 503 when required env vars are missing', async () => {
    delete process.env.VOTE_ANCHOR_PRIVATE_KEY;
    const res = await GET(
      new Request('http://localhost/api/anchor', {
        headers: { authorization: 'Bearer test-cron-secret' },
      }),
    );
    expect(res.status).toBe(503);
  });

  it('returns 401 when Authorization header is missing or wrong', async () => {
    const res1 = await GET(new Request('http://localhost/api/anchor'));
    expect(res1.status).toBe(401);

    const res2 = await POST(
      new Request('http://localhost/api/anchor', {
        headers: { authorization: 'Bearer wrong-secret' },
      }),
    );
    expect(res2.status).toBe(401);
  });

  it('returns 400 for invalid ballotId query param', async () => {
    const res = await GET(
      new Request('http://localhost/api/anchor?ballotId=not-a-uuid', {
        headers: { authorization: 'Bearer test-cron-secret' },
      }),
    );
    expect(res.status).toBe(400);
  });

  it('skips ballots with zero votes', async () => {
    mockFrom.mockImplementation((table: string) => {
      if (table === 'civic_proposals') {
        return {
          select: () => ({
            neq: () => ({
              order: async () => ({
                data: [{ id: BALLOT_ID, title: 'Zero Ballot', status: 'active', head_hash: null, bill_content_sha256: null }],
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === 'civic_proposal_options') {
        return {
          select: () => ({
            eq: async () => ({
              data: [{ option_key: 'for', vote_count: 0 }],
              error: null,
            }),
          }),
        };
      }
      return {
        select: () => ({
          eq: () => ({
            eq: () => ({
              order: () => ({
                limit: () => ({
                  maybeSingle: async () => ({ data: null, error: null }),
                }),
              }),
            }),
          }),
        }),
      };
    });

    const res = await GET(
      new Request('http://localhost/api/anchor', {
        headers: { authorization: 'Bearer test-cron-secret' },
      }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.anchored).toBe(0);
    expect(body.skipped).toBe(1);
    expect(body.results[0].status).toBe('skipped_no_votes');
    expect(mockWriteOnChainAnchor).not.toHaveBeenCalled();
  });

  it('refuses to anchor a ballot whose off-chain integrity verification fails', async () => {
    mockFrom.mockImplementation((table: string) => {
      if (table === 'civic_proposals') {
        return {
          select: () => ({
            neq: () => ({
              order: async () => ({
                data: [{ id: BALLOT_ID, title: 'Tampered', status: 'active', head_hash: HEAD_HEX, bill_content_sha256: null }],
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === 'civic_proposal_options') {
        return {
          select: () => ({
            eq: async () => ({
              data: [{ option_key: 'for', vote_count: 5 }],
              error: null,
            }),
          }),
        };
      }
      if (table === 'vote_events') {
        return {
          select: () => ({
            eq: () => ({
              order: async () => ({ data: [{ row_hash: HEAD_HEX }], error: null }),
            }),
          }),
        };
      }
      return {
        select: () => ({
          eq: () => ({
            eq: () => ({
              order: () => ({
                limit: () => ({
                  maybeSingle: async () => ({ data: null, error: null }),
                }),
              }),
            }),
          }),
        }),
      };
    });

    mockRpc.mockImplementation(async (fn: string) => {
      if (fn === 'verify_ballot_chain') return { data: false, error: null };
      return { data: true, error: null };
    });

    const res = await POST(
      new Request('http://localhost/api/anchor', {
        headers: { authorization: 'Bearer test-cron-secret' },
      }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.anchored).toBe(0);
    expect(body.results[0].status).toBe('skipped_integrity_failed');
    expect(mockWriteOnChainAnchor).not.toHaveBeenCalled();
  });

  it('anchors a verified ballot on-chain and inserts receipt into vote_anchors', async () => {
    const mockInsert = vi.fn().mockResolvedValue({ error: null });

    mockFrom.mockImplementation((table: string) => {
      if (table === 'civic_proposals') {
        return {
          select: () => ({
            neq: () => ({
              order: async () => ({
                data: [{ id: BALLOT_ID, title: 'Active Ballot', status: 'active', head_hash: `\\x${'ab'.repeat(32)}`, bill_content_sha256: null }],
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === 'civic_proposal_options') {
        return {
          select: () => ({
            eq: async () => ({
              data: [
                { option_key: 'for', vote_count: 7 },
                { option_key: 'against', vote_count: 3 },
              ],
              error: null,
            }),
          }),
        };
      }
      if (table === 'vote_events') {
        return {
          select: () => ({
            eq: () => ({
              order: async () => ({
                data: [{ row_hash: `\\x${'ab'.repeat(32)}` }],
                error: null,
              }),
            }),
          }),
        };
      }
      return {
        select: () => ({
          eq: () => ({
            eq: () => ({
              order: () => ({
                limit: () => ({
                  maybeSingle: async () => ({ data: null, error: null }),
                }),
              }),
            }),
          }),
        }),
        insert: (...args: unknown[]) => mockInsert(...args),
      };
    });

    mockRpc.mockResolvedValue({ data: true, error: null });
    mockReadOnChainAnchor.mockResolvedValue({
      configured: true,
      contractAddress: CONTRACT_ADDR,
      ballotIdBytes32: `0x${'33'.repeat(32)}`,
      latestEpoch: 0,
      anchor: null,
      rpcError: null,
    });
    mockWriteOnChainAnchor.mockResolvedValue({
      txHash: TX_HASH,
      blockNumber: 8400001,
      anchoredAtIso: '2026-12-18T10:00:00.000Z',
    });

    const res = await POST(
      new Request('http://localhost/api/anchor', {
        headers: { authorization: 'Bearer test-cron-secret' },
      }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.anchored).toBe(1);
    expect(body.failed).toBe(0);
    expect(body.results[0]).toMatchObject({
      ballotId: BALLOT_ID,
      status: 'anchored',
      epoch: 1,
      txHash: TX_HASH,
      blockNumber: 8400001,
      voteCount: 10,
      headHash: HEAD_HEX,
    });
    expect(mockWriteOnChainAnchor).toHaveBeenCalledTimes(1);
    expect(mockInsert).toHaveBeenCalledTimes(1);
  });

  it('skips duplicate on-chain anchor when DB receipt is missing but on-chain epoch already matches', async () => {
    const options = [
      { option_key: 'for', vote_count: 7 },
      { option_key: 'against', vote_count: 3 },
    ];
    const expectedTallyHash = computeTallyHash(BALLOT_ID, options);
    const expectedMerkleRoot = computeMerkleRoot([HEAD_HEX]);

    mockFrom.mockImplementation((table: string) => {
      if (table === 'civic_proposals') {
        return {
          select: () => ({
            neq: () => ({
              order: async () => ({
                data: [{ id: BALLOT_ID, title: 'Already On-Chain', status: 'active', head_hash: HEAD_HEX, bill_content_sha256: null }],
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === 'civic_proposal_options') {
        return {
          select: () => ({
            eq: async () => ({ data: options, error: null }),
          }),
        };
      }
      if (table === 'vote_events') {
        return {
          select: () => ({
            eq: () => ({
              order: async () => ({ data: [{ row_hash: HEAD_HEX }], error: null }),
            }),
          }),
        };
      }
      return {
        select: () => ({
          eq: () => ({
            eq: () => ({
              order: () => ({
                limit: () => ({
                  maybeSingle: async () => ({ data: null, error: null }),
                }),
              }),
            }),
          }),
        }),
      };
    });

    mockRpc.mockResolvedValue({ data: true, error: null });
    mockReadOnChainAnchor.mockResolvedValue({
      configured: true,
      contractAddress: CONTRACT_ADDR,
      ballotIdBytes32: `0x${'33'.repeat(32)}`,
      latestEpoch: 1,
      anchor: {
        epoch: 1,
        billContentHash: `0x${'00'.repeat(32)}`,
        headHash: HEAD_HEX,
        tallyHash: expectedTallyHash,
        merkleRoot: expectedMerkleRoot,
        voteCount: 10,
        anchoredAt: 1797588000,
        anchoredAtIso: '2026-12-18T10:00:00.000Z',
      },
      rpcError: null,
    });

    const res = await POST(
      new Request('http://localhost/api/anchor', {
        headers: { authorization: 'Bearer test-cron-secret' },
      }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.anchored).toBe(0);
    expect(body.skipped).toBe(1);
    expect(body.results[0]).toMatchObject({
      ballotId: BALLOT_ID,
      status: 'skipped_unchanged',
      epoch: 1,
    });
    expect(mockWriteOnChainAnchor).not.toHaveBeenCalled();
  });

  it('paginates vote_events past 1000 rows so merkleRoot covers all events', async () => {
    const page1 = Array.from({ length: 1000 }, () => ({ row_hash: `0x${'11'.repeat(32)}` as const }));
    const page2 = [{ row_hash: HEAD_HEX }];
    const expectedRoot = computeMerkleRoot([...page1, ...page2].map((e) => e.row_hash));
    const rangeMock = vi
      .fn()
      .mockResolvedValueOnce({ data: page1, error: null })
      .mockResolvedValueOnce({ data: page2, error: null });

    mockFrom.mockImplementation((table: string) => {
      if (table === 'civic_proposals') {
        return {
          select: () => ({
            neq: () => ({
              order: async () => ({
                data: [{ id: BALLOT_ID, title: 'Large Ballot', status: 'active', head_hash: HEAD_HEX, bill_content_sha256: null }],
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === 'civic_proposal_options') {
        return {
          select: () => ({
            eq: async () => ({ data: [{ option_key: 'for', vote_count: 1001 }], error: null }),
          }),
        };
      }
      if (table === 'vote_events') {
        return {
          select: () => ({
            eq: () => ({
              order: () => ({
                range: (...args: unknown[]) => rangeMock(...args),
              }),
            }),
          }),
        };
      }
      return {
        select: () => ({
          eq: () => ({
            eq: () => ({
              order: () => ({
                limit: () => ({
                  maybeSingle: async () => ({ data: null, error: null }),
                }),
              }),
            }),
          }),
        }),
      };
    });

    mockRpc.mockResolvedValue({ data: true, error: null });
    mockReadOnChainAnchor.mockResolvedValue({
      configured: true,
      contractAddress: CONTRACT_ADDR,
      ballotIdBytes32: `0x${'33'.repeat(32)}`,
      latestEpoch: 0,
      anchor: null,
      rpcError: null,
    });

    const res = await POST(
      new Request('http://localhost/api/anchor?dryRun=1', {
        headers: { authorization: 'Bearer test-cron-secret' },
      }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(rangeMock).toHaveBeenCalledTimes(2);
    expect(rangeMock).toHaveBeenNthCalledWith(1, 0, 999);
    expect(rangeMock).toHaveBeenNthCalledWith(2, 1000, 1999);
    expect(body.results[0].merkleRoot).toBe(expectedRoot);
  });

  it('does not double-count DB insert failure in both anchored and failed', async () => {
    mockFrom.mockImplementation((table: string) => {
      if (table === 'civic_proposals') {
        return {
          select: () => ({
            neq: () => ({
              order: async () => ({
                data: [{ id: BALLOT_ID, title: 'DB Fail Ballot', status: 'active', head_hash: HEAD_HEX, bill_content_sha256: null }],
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === 'civic_proposal_options') {
        return {
          select: () => ({
            eq: async () => ({ data: [{ option_key: 'for', vote_count: 3 }], error: null }),
          }),
        };
      }
      if (table === 'vote_events') {
        return {
          select: () => ({
            eq: () => ({
              order: async () => ({ data: [{ row_hash: HEAD_HEX }], error: null }),
            }),
          }),
        };
      }
      return {
        select: () => ({
          eq: () => ({
            eq: () => ({
              order: () => ({
                limit: () => ({
                  maybeSingle: async () => ({ data: null, error: null }),
                }),
              }),
            }),
          }),
        }),
        insert: async () => ({ error: { code: '23505', message: 'duplicate' } }),
      };
    });

    mockRpc.mockResolvedValue({ data: true, error: null });
    mockReadOnChainAnchor.mockResolvedValue({
      configured: true,
      contractAddress: CONTRACT_ADDR,
      ballotIdBytes32: `0x${'33'.repeat(32)}`,
      latestEpoch: 0,
      anchor: null,
      rpcError: null,
    });
    mockWriteOnChainAnchor.mockResolvedValue({
      txHash: TX_HASH,
      blockNumber: 8400002,
      anchoredAtIso: '2026-12-18T10:00:00.000Z',
    });

    const res = await POST(
      new Request('http://localhost/api/anchor', {
        headers: { authorization: 'Bearer test-cron-secret' },
      }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.anchored).toBe(0);
    expect(body.failed).toBe(1);
    expect(body.results[0].status).toBe('error');
  });

  it('persists pending receipt (block_number=null) when receipt confirmation times out', async () => {
    const mockInsert = vi.fn().mockResolvedValue({ error: null });

    mockFrom.mockImplementation((table: string) => {
      if (table === 'civic_proposals') {
        return {
          select: () => ({
            neq: () => ({
              order: async () => ({
                data: [{ id: BALLOT_ID, title: 'Slow RSK Block', status: 'active', head_hash: HEAD_HEX, bill_content_sha256: null }],
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === 'civic_proposal_options') {
        return {
          select: () => ({
            eq: async () => ({ data: [{ option_key: 'for', vote_count: 1 }], error: null }),
          }),
        };
      }
      if (table === 'vote_events') {
        return {
          select: () => ({
            eq: () => ({
              order: async () => ({ data: [{ row_hash: HEAD_HEX }], error: null }),
            }),
          }),
        };
      }
      return {
        select: () => ({
          eq: () => ({
            eq: () => ({
              order: () => ({
                limit: () => ({
                  maybeSingle: async () => ({ data: null, error: null }),
                }),
              }),
            }),
          }),
        }),
        insert: (...args: unknown[]) => mockInsert(...args),
      };
    });

    mockRpc.mockResolvedValue({ data: true, error: null });
    mockReadOnChainAnchor.mockResolvedValue({
      configured: true,
      contractAddress: CONTRACT_ADDR,
      ballotIdBytes32: `0x${'33'.repeat(32)}`,
      latestEpoch: 0,
      anchor: null,
      rpcError: null,
    });
    mockWriteOnChainAnchor.mockResolvedValue({
      txHash: TX_HASH,
      blockNumber: null,
      anchoredAtIso: '2026-12-18T10:00:00.000Z',
      confirmed: false,
    });

    const res = await POST(
      new Request('http://localhost/api/anchor?limit=1', {
        headers: { authorization: 'Bearer test-cron-secret' },
      }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.anchored).toBe(1);
    expect(body.failed).toBe(0);
    expect(body.results[0]).toMatchObject({
      ballotId: BALLOT_ID,
      status: 'anchored',
      epoch: 1,
      txHash: TX_HASH,
      blockNumber: null,
      confirmed: false,
    });
    expect(mockInsert).toHaveBeenCalledWith(
      expect.objectContaining({
        ballot_id: BALLOT_ID,
        epoch: 1,
        tx_hash: TX_HASH,
        block_number: null,
      }),
    );
  });

  it('reconciles a pending vote_anchors row once the tx is confirmed on-chain', async () => {
    const options = [{ option_key: 'for', vote_count: 1 }];
    const expectedTallyHash = computeTallyHash(BALLOT_ID, options);
    const mockUpdateEq = vi.fn().mockResolvedValue({ error: null });
    const mockUpdate = vi.fn().mockReturnValue({ eq: mockUpdateEq });

    mockFrom.mockImplementation((table: string) => {
      if (table === 'civic_proposals') {
        return {
          select: () => ({
            neq: () => ({
              order: async () => ({
                data: [{ id: BALLOT_ID, title: 'Pending Receipt', status: 'active', head_hash: HEAD_HEX, bill_content_sha256: null }],
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === 'civic_proposal_options') {
        return {
          select: () => ({
            eq: async () => ({ data: options, error: null }),
          }),
        };
      }
      return {
        select: () => ({
          eq: () => ({
            eq: () => ({
              order: () => ({
                limit: () => ({
                  maybeSingle: async () => ({
                    data: {
                      id: 'anchor-row-1',
                      epoch: 1,
                      tx_hash: TX_HASH,
                      block_number: null,
                      head_hash: HEAD_HEX,
                      tally_hash: expectedTallyHash,
                      vote_count: 1,
                    },
                    error: null,
                  }),
                }),
              }),
            }),
          }),
        }),
        update: (...args: unknown[]) => mockUpdate(...args),
      };
    });

    mockReadOnChainReceipt.mockResolvedValue({
      status: 'confirmed',
      blockNumber: 8414038,
      anchoredAtIso: '2026-12-18T06:46:30.000Z',
    });

    const res = await POST(
      new Request('http://localhost/api/anchor', {
        headers: { authorization: 'Bearer test-cron-secret' },
      }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.skipped).toBe(1);
    expect(body.results[0]).toMatchObject({
      ballotId: BALLOT_ID,
      status: 'skipped_unchanged',
      epoch: 1,
      txHash: TX_HASH,
      blockNumber: 8414038,
    });
    expect(mockUpdate).toHaveBeenCalledWith({
      block_number: 8414038,
      anchored_at: '2026-12-18T06:46:30.000Z',
    });
    expect(mockUpdateEq).toHaveBeenCalledWith('id', 'anchor-row-1');
    expect(mockWriteOnChainAnchor).not.toHaveBeenCalled();
  });

  it('skips anchoring when vote_events tail row_hash diverges from ballot head_hash (concurrent vote skew)', async () => {
    const newerHash = `0x${'cd'.repeat(32)}` as const;

    mockFrom.mockImplementation((table: string) => {
      if (table === 'civic_proposals') {
        return {
          select: () => ({
            neq: () => ({
              order: async () => ({
                data: [{ id: BALLOT_ID, title: 'Concurrent Vote', status: 'active', head_hash: HEAD_HEX, bill_content_sha256: null }],
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === 'civic_proposal_options') {
        return {
          select: () => ({
            eq: async () => ({ data: [{ option_key: 'for', vote_count: 2 }], error: null }),
          }),
        };
      }
      if (table === 'vote_events') {
        return {
          select: () => ({
            eq: () => ({
              order: async () => ({
                data: [{ row_hash: HEAD_HEX }, { row_hash: newerHash }],
                error: null,
              }),
            }),
          }),
        };
      }
      return {
        select: () => ({
          eq: () => ({
            eq: () => ({
              order: () => ({
                limit: () => ({
                  maybeSingle: async () => ({ data: null, error: null }),
                }),
              }),
            }),
          }),
        }),
      };
    });

    mockRpc.mockResolvedValue({ data: true, error: null });

    const res = await POST(
      new Request('http://localhost/api/anchor', {
        headers: { authorization: 'Bearer test-cron-secret' },
      }),
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.anchored).toBe(0);
    expect(body.skipped).toBe(1);
    expect(body.results[0].status).toBe('skipped_integrity_failed');
    expect(body.results[0].error).toMatch(/Snapshot mismatch/i);
    expect(mockWriteOnChainAnchor).not.toHaveBeenCalled();
  });
});
