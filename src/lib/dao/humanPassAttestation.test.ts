import { afterEach, describe, expect, it, vi } from 'vitest';
import { decodeFunctionData, getAddress, keccak256, encodePacked, recoverTypedDataAddress, toHex, type Address, type Hex } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import {
  AttestorConfigError,
  HUMAN_PASS_ABI,
  HUMAN_PASS_EIP712_DOMAIN_NAME,
  HUMAN_PASS_EIP712_DOMAIN_VERSION,
  HUMAN_PASS_EIP712_TYPES,
  HUMAN_PASS_NULLIFIER_DOMAIN,
  deriveHumanPassNullifier,
  readHumanPassOnChainState,
  resolveAttestorAccount,
  resolveHumanPassAddress,
  resolveHumanPassChainId,
  signHumanPassAttestation,
  verifyHumanPassAttestation,
} from './humanPassAttestation';

const TEST_ATTESTOR_KEY: Hex = keccak256(toHex('utp-test-humanpass-attestor-key'));
const TEST_CONTRACT: Address = '0x1111111111111111111111111111111111111111';
const TEST_RECIPIENT: Address = '0x70997970C51812dc3A010C7d01b50e0d17dc79C8';
const TEST_USER_ID = '550e8400-e29b-41d4-a716-446655440000';

describe('humanPassAttestation', () => {
  it('derives deterministic domain-separated bytes32 nullifierHash matching Solidity abi.encodePacked', () => {
    const h1 = deriveHumanPassNullifier(TEST_USER_ID);
    const h2 = deriveHumanPassNullifier(`  ${TEST_USER_ID.toUpperCase()}  `);
    const expected = keccak256(
      encodePacked(['string', 'string'], [HUMAN_PASS_NULLIFIER_DOMAIN, TEST_USER_ID]),
    );

    expect(h1).toBe(expected);
    expect(h1).toBe(h2);
    expect(h1).toMatch(/^0x[0-9a-f]{64}$/);
  });

  it('rejects empty userId when deriving nullifierHash', () => {
    expect(() => deriveHumanPassNullifier('   ')).toThrow(/userId/i);
  });

  it('signs EIP-712 typed data matching HumanPass.sol domain & Mint struct and recovers attestor', async () => {
    const account = privateKeyToAccount(TEST_ATTESTOR_KEY);
    const nullifierHash = deriveHumanPassNullifier(TEST_USER_ID);
    const deadline = BigInt(1_900_000_000);
    const nonce = BigInt(0);

    const signed = await signHumanPassAttestation({
      attestorPrivateKey: TEST_ATTESTOR_KEY,
      chainId: 31,
      verifyingContract: TEST_CONTRACT,
      to: TEST_RECIPIENT.toLowerCase() as Address,
      nullifierHash,
      nonce,
      deadline,
    });

    expect(signed.to).toBe(getAddress(TEST_RECIPIENT));
    expect(signed.nullifierHash).toBe(nullifierHash);
    expect(signed.nonce).toBe(nonce);
    expect(signed.deadline).toBe(deadline);

    const recovered = await recoverTypedDataAddress({
      domain: {
        name: HUMAN_PASS_EIP712_DOMAIN_NAME,
        version: HUMAN_PASS_EIP712_DOMAIN_VERSION,
        chainId: 31,
        verifyingContract: TEST_CONTRACT,
      },
      types: HUMAN_PASS_EIP712_TYPES,
      primaryType: 'Mint',
      message: {
        to: getAddress(TEST_RECIPIENT),
        nullifierHash,
        nonce,
        deadline,
      },
      signature: signed.signature,
    });

    expect(recovered).toBe(account.address);

    const isValid = await verifyHumanPassAttestation({
      expectedAttestor: account.address,
      chainId: 31,
      verifyingContract: TEST_CONTRACT,
      to: signed.to,
      nullifierHash,
      nonce,
      deadline,
      signature: signed.signature,
    });
    expect(isValid).toBe(true);
  });

  it('fails verification if chainId, contract, recipient, nonce, or deadline changes', async () => {
    const account = privateKeyToAccount(TEST_ATTESTOR_KEY);
    const nullifierHash = deriveHumanPassNullifier(TEST_USER_ID);
    const deadline = BigInt(1_900_000_000);

    const signed = await signHumanPassAttestation({
      attestorPrivateKey: TEST_ATTESTOR_KEY,
      chainId: 31,
      verifyingContract: TEST_CONTRACT,
      to: TEST_RECIPIENT,
      nullifierHash,
      nonce: BigInt(0),
      deadline,
    });

    const base = {
      expectedAttestor: account.address,
      chainId: 31,
      verifyingContract: TEST_CONTRACT,
      to: TEST_RECIPIENT,
      nullifierHash,
      nonce: BigInt(0),
      deadline,
      signature: signed.signature,
    };

    expect(await verifyHumanPassAttestation({ ...base, chainId: 31337 })).toBe(false);
    expect(
      await verifyHumanPassAttestation({
        ...base,
        verifyingContract: '0x2222222222222222222222222222222222222222',
      }),
    ).toBe(false);
    expect(
      await verifyHumanPassAttestation({
        ...base,
        to: '0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC',
      }),
    ).toBe(false);
    expect(await verifyHumanPassAttestation({ ...base, nonce: BigInt(1) })).toBe(false);
    expect(await verifyHumanPassAttestation({ ...base, deadline: deadline + BigInt(1) })).toBe(
      false,
    );
  });

  it('fails closed without leaking key when HUMANPASS_ATTESTOR_PRIVATE_KEY is missing or malformed', () => {
    expect(() => resolveAttestorAccount({})).toThrow(AttestorConfigError);
    const badKey = 'not-a-private-key-secret-value';
    try {
      resolveAttestorAccount({ HUMANPASS_ATTESTOR_PRIVATE_KEY: badKey });
      expect.unreachable('should have thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(AttestorConfigError);
      expect((err as Error).message).not.toContain(badKey);
    }
  });

  it('resolves valid HumanPass contract address and ignores zero/invalid addresses', () => {
    expect(resolveHumanPassAddress({})).toBeNull();
    expect(
      resolveHumanPassAddress({
        NEXT_PUBLIC_HUMANPASS_ADDRESS: '0x0000000000000000000000000000000000000000',
      }),
    ).toBeNull();
    expect(resolveHumanPassAddress({ NEXT_PUBLIC_HUMANPASS_ADDRESS: '0x1234' })).toBeNull();
    expect(
      resolveHumanPassAddress({ NEXT_PUBLIC_HUMANPASS_ADDRESS: TEST_CONTRACT }),
    ).toBe(getAddress(TEST_CONTRACT));
  });

  it('resolves HumanPass chainId with Rootstock Testnet (31) default', () => {
    expect(resolveHumanPassChainId({})).toBe(31);
    expect(resolveHumanPassChainId({ NEXT_PUBLIC_CHAIN_ID: '31337' })).toBe(31337);
    expect(resolveHumanPassChainId({ NEXT_PUBLIC_CHAIN_ID: 'invalid' })).toBe(31);
  });
});

describe('readHumanPassOnChainState', () => {
  const NOW = 1_800_000_000;
  const ATTESTOR = '0x70997970C51812dc3A010C7d01b50e0d17dc79C8';

  /** Answers JSON-RPC like a node that has minted `minted` passes today. */
  function stubNode(minted: number) {
    const word = (n: number | bigint) => `0x${n.toString(16).padStart(64, '0')}`;
    const results: Record<string, string> = {
      mintNonce: word(0),
      passOfNullifier: word(0),
      passOfHolder: word(0),
      mintPaused: word(0),
      attestor: word(BigInt(ATTESTOR)),
      dailyMintLimit: word(25),
    };
    const answer = ({ id, method, params }: { id: number; method: string; params: [{ data: Hex }] }) => {
      if (method === 'eth_chainId') return { jsonrpc: '2.0', id, result: '0x1f' };
      if (method === 'eth_getBlockByNumber') {
        return { jsonrpc: '2.0', id, result: { timestamp: `0x${NOW.toString(16)}`, transactions: [] } };
      }
      const call = decodeFunctionData({ abi: HUMAN_PASS_ABI, data: params[0].data });
      if (call.functionName === 'mintedOnDay') {
        const today = call.args[0] === BigInt(Math.floor(NOW / 86_400));
        return { jsonrpc: '2.0', id, result: word(today ? minted : 0) };
      }
      return { jsonrpc: '2.0', id, result: results[call.functionName] };
    };
    vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => Response.json(answer(JSON.parse(String(init.body)))));
  }

  afterEach(() => vi.unstubAllGlobals());

  it.each([
    [0, 25],
    [24, 1],
    [25, 0],
  ])('after %i mints today reports %i left, with the chain and attestor', async (minted, left) => {
    stubNode(minted);
    const state = await readHumanPassOnChainState({
      contractAddress: '0x1111111111111111111111111111111111111111',
      rpcUrl: 'http://node.test',
      walletAddress: ATTESTOR,
      nullifierHash: `0x${'aa'.repeat(32)}`,
    });
    expect(state).toMatchObject({ chainId: 31, attestor: ATTESTOR, dailyMintsLeft: BigInt(left) });
  });
});
