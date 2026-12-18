import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  ZERO_BYTES32,
  ballotIdToBytes32,
  computeMerkleRoot,
  computeTallyHash,
  normalizeBytes32,
  readOnChainAnchor,
  readOnChainReceipt,
  resolveVoteAnchorAddress,
  writeOnChainAnchor,
} from './voteAnchor';

const mockReadContract = vi.fn();
const mockWriteContract = vi.fn();
const mockWaitForTransactionReceipt = vi.fn();
const mockGetTransactionReceipt = vi.fn();
const mockGetBlock = vi.fn();

vi.mock('viem', async () => {
  const actual = await vi.importActual<typeof import('viem')>('viem');
  return {
    ...actual,
    createPublicClient: () => ({
      readContract: (...args: unknown[]) => mockReadContract(...args),
      waitForTransactionReceipt: (...args: unknown[]) => mockWaitForTransactionReceipt(...args),
      getTransactionReceipt: (...args: unknown[]) => mockGetTransactionReceipt(...args),
      getBlock: (...args: unknown[]) => mockGetBlock(...args),
    }),
    createWalletClient: () => ({
      writeContract: (...args: unknown[]) => mockWriteContract(...args),
    }),
  };
});

const SAMPLE_UUID = '11111111-2222-3333-4444-555555555555';
const SAMPLE_ADDR = '0x6aC26Fe5F1e5802203431366E0F9F8e39026e703';
const HASH_A = `0x${'aa'.repeat(32)}` as const;
const HASH_B = `0x${'bb'.repeat(32)}` as const;
const HASH_C = `0x${'cc'.repeat(32)}` as const;

describe('voteAnchor library', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('derives deterministic lowercase bytes32 ballot IDs', () => {
    const a = ballotIdToBytes32(SAMPLE_UUID);
    const b = ballotIdToBytes32(`  ${SAMPLE_UUID.toUpperCase()}  `);
    expect(a).toBe(b);
    expect(a).toMatch(/^0x[0-9a-f]{64}$/);
  });

  it('normalizes Postgres bytea, 0x hex, raw hex, and null/empty to bytes32', () => {
    expect(normalizeBytes32(null)).toBe(ZERO_BYTES32);
    expect(normalizeBytes32('')).toBe(ZERO_BYTES32);
    expect(normalizeBytes32(`\\x${'AB'.repeat(32)}`)).toBe(`0x${'ab'.repeat(32)}`);
    expect(normalizeBytes32(`0x${'CD'.repeat(32)}`)).toBe(`0x${'cd'.repeat(32)}`);
    expect(normalizeBytes32('ef'.repeat(32))).toBe(`0x${'ef'.repeat(32)}`);
    expect(() => normalizeBytes32('0x1234')).toThrow(/Invalid bytes32/);
  });

  it('computes order-independent deterministic tally hashes', () => {
    const h1 = computeTallyHash(SAMPLE_UUID, [
      { option_key: 'yes', vote_count: 10 },
      { option_key: 'no', vote_count: 3 },
    ]);
    const h2 = computeTallyHash(SAMPLE_UUID, [
      { option_key: 'no', vote_count: 3 },
      { option_key: 'yes', vote_count: 10 },
    ]);
    const h3 = computeTallyHash(SAMPLE_UUID, [
      { option_key: 'yes', vote_count: 11 },
      { option_key: 'no', vote_count: 3 },
    ]);
    expect(h1).toBe(h2);
    expect(h1).not.toBe(h3);
    expect(h1).toMatch(/^0x[0-9a-f]{64}$/);
  });

  it('computes SHA-256 Merkle roots for 0, 1, even, and odd leaf counts', () => {
    expect(computeMerkleRoot([])).toBe(ZERO_BYTES32);
    expect(computeMerkleRoot([HASH_A])).toBe(HASH_A);

    const root2 = computeMerkleRoot([HASH_A, HASH_B]);
    const root3 = computeMerkleRoot([HASH_A, HASH_B, HASH_C]);
    expect(root2).toMatch(/^0x[0-9a-f]{64}$/);
    expect(root3).toMatch(/^0x[0-9a-f]{64}$/);
    expect(root2).not.toBe(root3);
  });

  it('validates NEXT_PUBLIC_VOTE_ANCHOR_ADDRESS and rejects zero/invalid addresses', () => {
    expect(resolveVoteAnchorAddress({ NEXT_PUBLIC_VOTE_ANCHOR_ADDRESS: SAMPLE_ADDR })).toBe(SAMPLE_ADDR);
    expect(resolveVoteAnchorAddress({ NEXT_PUBLIC_VOTE_ANCHOR_ADDRESS: '0x0000000000000000000000000000000000000000' })).toBeNull();
    expect(resolveVoteAnchorAddress({ NEXT_PUBLIC_VOTE_ANCHOR_ADDRESS: 'not-an-address' })).toBeNull();
    expect(resolveVoteAnchorAddress({})).toBeNull();
  });

  it('returns configured=false when contract address is absent', async () => {
    const res = await readOnChainAnchor(SAMPLE_UUID, { contractAddress: null });
    expect(res.configured).toBe(false);
    expect(res.anchor).toBeNull();
    expect(mockReadContract).not.toHaveBeenCalled();
  });

  it('reads latestEpoch and getAnchor from chain when anchored', async () => {
    mockReadContract
      .mockResolvedValueOnce(2)
      .mockResolvedValueOnce({
        billContentHash: ZERO_BYTES32,
        headHash: HASH_A,
        tallyHash: HASH_B,
        merkleRoot: HASH_C,
        voteCount: BigInt(42),
        anchoredAt: BigInt(1765000000),
      });

    const res = await readOnChainAnchor(SAMPLE_UUID, { contractAddress: SAMPLE_ADDR });
    expect(res.configured).toBe(true);
    expect(res.latestEpoch).toBe(2);
    expect(res.rpcError).toBeNull();
    expect(res.anchor).toEqual({
      epoch: 2,
      billContentHash: ZERO_BYTES32,
      headHash: HASH_A,
      tallyHash: HASH_B,
      merkleRoot: HASH_C,
      voteCount: 42,
      anchoredAt: 1765000000,
      anchoredAtIso: new Date(1765000000 * 1000).toISOString(),
    });
  });

  it('degrades gracefully when RPC read throws', async () => {
    mockReadContract.mockRejectedValueOnce(new Error('RPC timeout'));

    const res = await readOnChainAnchor(SAMPLE_UUID, { contractAddress: SAMPLE_ADDR });
    expect(res.configured).toBe(true);
    expect(res.anchor).toBeNull();
    expect(res.rpcError).toContain('RPC timeout');
  });

  it('preserves txHash with blockNumber=null when waitForTransactionReceipt times out', async () => {
    const txHash = `0x${'99'.repeat(32)}` as const;
    mockWriteContract.mockResolvedValueOnce(txHash);
    const timeoutErr = new Error('Timed out while waiting for transaction receipt');
    timeoutErr.name = 'WaitForTransactionReceiptTimeoutError';
    mockWaitForTransactionReceipt.mockRejectedValueOnce(timeoutErr);

    const res = await writeOnChainAnchor({
      contractAddress: SAMPLE_ADDR,
      privateKey: `0x${'11'.repeat(32)}`,
      ballotIdBytes32: HASH_A,
      epoch: 1,
      billContentHash: ZERO_BYTES32,
      headHash: HASH_A,
      tallyHash: HASH_B,
      merkleRoot: HASH_C,
      voteCount: 1,
    });

    expect(res.txHash).toBe(txHash);
    expect(res.blockNumber).toBeNull();
    expect(res.confirmed).toBe(false);
  });

  it('reads confirmed, reverted, and pending on-chain receipts', async () => {
    const txHash = `0x${'88'.repeat(32)}` as const;

    mockGetTransactionReceipt.mockResolvedValueOnce({ status: 'success', blockNumber: BigInt(8414038) });
    mockGetBlock.mockResolvedValueOnce({ timestamp: BigInt(1797576390) });
    const confirmed = await readOnChainReceipt(txHash);
    expect(confirmed).toEqual({
      status: 'confirmed',
      blockNumber: 8414038,
      anchoredAtIso: new Date(1797576390 * 1000).toISOString(),
    });

    mockGetTransactionReceipt.mockResolvedValueOnce({ status: 'reverted', blockNumber: BigInt(8414039) });
    const reverted = await readOnChainReceipt(txHash);
    expect(reverted).toEqual({
      status: 'reverted',
      blockNumber: 8414039,
      anchoredAtIso: null,
    });

    mockGetTransactionReceipt.mockRejectedValueOnce(new Error('TransactionReceiptNotFoundError'));
    const pending = await readOnChainReceipt(txHash);
    expect(pending).toEqual({
      status: 'pending',
      blockNumber: null,
      anchoredAtIso: null,
    });
  });
});
