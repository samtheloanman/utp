import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { privateKeyToAccount } from 'viem/accounts';
import { keccak256, toHex, type Address, type Hex } from 'viem';

const mockRequireUser = vi.fn();
const mockRpc = vi.fn();
const mockMaybeSingle = vi.fn();
const mockEq = vi.fn(() => ({ maybeSingle: mockMaybeSingle }));
const mockSelect = vi.fn(() => ({ eq: mockEq }));
const mockFrom = vi.fn();
const mockReadOnChainState = vi.fn();

vi.mock('@/lib/supabaseAuth/requireUser', () => ({
  requireUser: (...args: unknown[]) => mockRequireUser(...args),
}));

vi.mock('@/lib/supabaseAuth/userClient', () => ({
  createUserScopedClient: () => ({
    rpc: (...args: unknown[]) => mockRpc(...args),
    from: (table: string) => {
      mockFrom(table);
      return { select: mockSelect };
    },
  }),
}));

vi.mock('@/lib/edgeGuard', () => ({
  guardRequest: vi.fn().mockResolvedValue(null),
}));

vi.mock('@/lib/dao/humanPassAttestation', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/dao/humanPassAttestation')>();
  return {
    ...actual,
    readHumanPassOnChainState: (...args: unknown[]) => mockReadOnChainState(...args),
  };
});

import { POST } from './route';
import {
  deriveHumanPassNullifier,
  verifyHumanPassAttestation,
  type HumanPassOnChainState,
} from '@/lib/dao/humanPassAttestation';

const USER_ID = '550e8400-e29b-41d4-a716-446655440000';
const TEST_ATTESTOR_KEY: Hex = keccak256(toHex('utp-test-humanpass-attestor-key'));
const CONTRACT_ADDR: Address = '0x1111111111111111111111111111111111111111';
const WALLET_ADDR: Address = '0x70997970C51812dc3A010C7d01b50e0d17dc79C8';
const RECOVERY_WALLET: Address = '0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC';

function onChainState(over: Partial<HumanPassOnChainState> = {}): HumanPassOnChainState {
  return {
    chainId: 31,
    attestor: privateKeyToAccount(TEST_ATTESTOR_KEY).address,
    dailyMintsLeft: BigInt(25),
    nonce: BigInt(0),
    passOfNullifier: BigInt(0),
    passOfHolder: BigInt(0),
    mintPaused: false,
    ...over,
  };
}

function makeReq(body: unknown) {
  return new NextRequest('http://localhost/api/dao/attest', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('/api/dao/attest', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('HUMANPASS_ATTESTOR_PRIVATE_KEY', TEST_ATTESTOR_KEY);
    vi.stubEnv('NEXT_PUBLIC_HUMANPASS_ADDRESS', CONTRACT_ADDR);
    vi.stubEnv('NEXT_PUBLIC_CHAIN_ID', '31');
    mockRequireUser.mockResolvedValue({ user: { id: USER_ID }, accessToken: 'tok' });
    mockReadOnChainState.mockResolvedValue(onChainState({ nonce: BigInt(0), passOfNullifier: BigInt(0), mintPaused: false }));
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('returns 401 when unauthenticated', async () => {
    mockRequireUser.mockResolvedValue({
      error: Response.json({ message: 'Unauthorized' }, { status: 401 }),
    });

    const res = await POST(makeReq({ walletAddress: WALLET_ADDR }));
    expect(res.status).toBe(401);
  });

  it('returns 400 for missing, malformed, or zero walletAddress', async () => {
    for (const walletAddress of [
      undefined,
      '',
      '0x1234',
      '0x0000000000000000000000000000000000000000',
    ]) {
      const res = await POST(makeReq({ walletAddress }));
      expect(res.status).toBe(400);
    }
  });

  it('returns 503 when HUMANPASS_ATTESTOR_PRIVATE_KEY is missing', async () => {
    vi.stubEnv('HUMANPASS_ATTESTOR_PRIVATE_KEY', '');

    const res = await POST(makeReq({ walletAddress: WALLET_ADDR }));
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.signature).toBeUndefined();
  });

  it('returns 503 when NEXT_PUBLIC_HUMANPASS_ADDRESS is not configured', async () => {
    vi.stubEnv('NEXT_PUBLIC_HUMANPASS_ADDRESS', '');

    const res = await POST(makeReq({ walletAddress: WALLET_ADDR }));
    expect(res.status).toBe(503);
  });

  it('returns 403 for unapproved, pending, or revoked users', async () => {
    for (const row of [
      null,
      { user_id: USER_ID, status: 'pending', attested_at: null },
      { user_id: USER_ID, status: 'revoked', attested_at: null },
    ]) {
      mockMaybeSingle.mockResolvedValueOnce({ data: row, error: null });
      const res = await POST(makeReq({ walletAddress: WALLET_ADDR }));
      expect(res.status).toBe(403);
    }
  });

  it('returns 409 on repeat attestation request when already attested', async () => {
    mockMaybeSingle.mockResolvedValue({
      data: {
        user_id: USER_ID,
        status: 'approved',
        attested_at: '2026-12-23T00:00:00.000Z',
      },
      error: null,
    });

    const res = await POST(makeReq({ walletAddress: WALLET_ADDR }));
    expect(res.status).toBe(409);
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it('returns 409 when atomic DB claim detects concurrent duplicate attestation (23505)', async () => {
    mockMaybeSingle.mockResolvedValue({
      data: { user_id: USER_ID, status: 'approved', attested_at: null },
      error: null,
    });
    mockRpc.mockResolvedValue({
      data: null,
      error: { code: '23505', message: 'attestation already issued' },
    });

    const res = await POST(makeReq({ walletAddress: WALLET_ADDR }));
    expect(res.status).toBe(409);
  });

  it('returns 409 when user or wallet already holds a live pass on-chain', async () => {
    mockMaybeSingle.mockResolvedValue({
      data: { user_id: USER_ID, status: 'approved', attested_at: null },
      error: null,
    });
    mockReadOnChainState.mockResolvedValueOnce(onChainState({ nonce: BigInt(1), passOfNullifier: BigInt(1), mintPaused: false }));

    const res = await POST(makeReq({ walletAddress: WALLET_ADDR }));
    expect(res.status).toBe(409);
  });

  it('returns 503 when contract minting is paused or RPC state read fails', async () => {
    mockMaybeSingle.mockResolvedValue({
      data: { user_id: USER_ID, status: 'approved', attested_at: null },
      error: null,
    });
    mockReadOnChainState.mockResolvedValueOnce(onChainState({ nonce: BigInt(0), passOfNullifier: BigInt(0), mintPaused: true }));

    const pausedRes = await POST(makeReq({ walletAddress: WALLET_ADDR }));
    expect(pausedRes.status).toBe(503);

    mockReadOnChainState.mockRejectedValueOnce(new Error('RPC timeout'));
    const rpcErrRes = await POST(makeReq({ walletAddress: WALLET_ADDR }));
    expect(rpcErrRes.status).toBe(503);
  });

  it.each([
    ['the RPC is on another chain', { chainId: 30 }, 503],
    ['the signing key is not the on-chain attestor', { attestor: RECOVERY_WALLET }, 503],
    ['the daily mint limit is used up', { dailyMintsLeft: BigInt(0) }, 429],
  ])('does not use up the one-time claim when %s', async (_label, over, status) => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    mockMaybeSingle.mockResolvedValue({
      data: { user_id: USER_ID, status: 'approved', attested_at: null },
      error: null,
    });
    mockReadOnChainState.mockResolvedValueOnce(onChainState(over));

    const res = await POST(makeReq({ walletAddress: WALLET_ADDR }));
    expect(res.status).toBe(status);
    expect((await res.json()).signature).toBeUndefined();
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it('signs and returns a verifiable EIP-712 attestation for an approved tester', async () => {
    mockMaybeSingle.mockResolvedValue({
      data: { user_id: USER_ID, status: 'approved', attested_at: null },
      error: null,
    });
    mockRpc.mockResolvedValue({
      data: { user_id: USER_ID, status: 'approved', attested_at: '2026-12-23T10:00:00.000Z' },
      error: null,
    });

    const res = await POST(makeReq({ walletAddress: WALLET_ADDR.toLowerCase() }));
    expect(res.status).toBe(200);
    const body = await res.json();

    expect(body.to).toBe(WALLET_ADDR);
    expect(body.nullifierHash).toBe(deriveHumanPassNullifier(USER_ID));
    expect(body.nonce).toBe('0');
    expect(body.humanPassAddress).toBe(CONTRACT_ADDR);
    expect(body.chainId).toBe(31);
    expect(BigInt(body.deadline)).toBeGreaterThan(BigInt(Math.floor(Date.now() / 1000)));

    const attestor = privateKeyToAccount(TEST_ATTESTOR_KEY);
    const valid = await verifyHumanPassAttestation({
      expectedAttestor: attestor.address,
      chainId: body.chainId,
      verifyingContract: body.humanPassAddress,
      to: body.to,
      nullifierHash: body.nullifierHash,
      nonce: BigInt(body.nonce),
      deadline: BigInt(body.deadline),
      signature: body.signature,
    });
    expect(valid).toBe(true);
  });

  it('supports recovery re-attestation with incremented on-chain nonce after revoke + re-approval', async () => {
    mockMaybeSingle.mockResolvedValue({
      data: { user_id: USER_ID, status: 'approved', attested_at: null },
      error: null,
    });
    mockReadOnChainState.mockResolvedValueOnce(onChainState({ nonce: BigInt(1), passOfNullifier: BigInt(0), mintPaused: false }));
    mockRpc.mockResolvedValue({
      data: { user_id: USER_ID, status: 'approved', attested_at: '2026-12-23T11:00:00.000Z' },
      error: null,
    });

    const res = await POST(makeReq({ walletAddress: RECOVERY_WALLET }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.to).toBe(RECOVERY_WALLET);
    expect(body.nonce).toBe('1');

    const attestor = privateKeyToAccount(TEST_ATTESTOR_KEY);
    expect(
      await verifyHumanPassAttestation({
        expectedAttestor: attestor.address,
        chainId: 31,
        verifyingContract: CONTRACT_ADDR,
        to: RECOVERY_WALLET,
        nullifierHash: body.nullifierHash,
        nonce: BigInt(1),
        deadline: BigInt(body.deadline),
        signature: body.signature,
      }),
    ).toBe(true);
  });
});
