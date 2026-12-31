import {
  createPublicClient,
  encodePacked,
  getAddress,
  http,
  isAddress,
  keccak256,
  recoverTypedDataAddress,
  type Address,
  type Hex,
} from 'viem';
import { privateKeyToAccount, type PrivateKeyAccount } from 'viem/accounts';
import {
  DEFAULT_RSK_TESTNET_RPC_URL,
  DEFAULT_UTP_ALPHA_RPC_URL,
  HARDHAT_CHAIN_ID,
  RSK_TESTNET_CHAIN_ID,
} from '@/lib/contracts';

export const HUMAN_PASS_NULLIFIER_DOMAIN = 'UTP_ALPHA_HUMANPASS_V1';
export const HUMAN_PASS_EIP712_DOMAIN_NAME = 'HumanPass';
export const HUMAN_PASS_EIP712_DOMAIN_VERSION = '1';
export const DEFAULT_ATTESTATION_TTL_SECONDS = 900; // 15 minutes
export const MIN_ATTESTATION_TTL_SECONDS = 60;
export const MAX_ATTESTATION_TTL_SECONDS = 3600;

const SECONDS_PER_DAY = BigInt(86_400);
const ZERO_ADDRESS = '0x0000000000000000000000000000000000000000';
const PRIVATE_KEY_RE = /^0x[0-9a-fA-F]{64}$/;

export const HUMAN_PASS_EIP712_TYPES = {
  Mint: [
    { name: 'to', type: 'address' },
    { name: 'nullifierHash', type: 'bytes32' },
    { name: 'nonce', type: 'uint256' },
    { name: 'deadline', type: 'uint256' },
  ],
} as const;

export const HUMAN_PASS_ABI = [
  {
    type: 'function',
    name: 'mint',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'to', type: 'address' },
      { name: 'nullifierHash', type: 'bytes32' },
      { name: 'deadline', type: 'uint256' },
      { name: 'attestorSig', type: 'bytes' },
    ],
    outputs: [{ name: 'tokenId', type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'mintNonce',
    stateMutability: 'view',
    inputs: [{ name: '', type: 'bytes32' }],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'passOfNullifier',
    stateMutability: 'view',
    inputs: [{ name: '', type: 'bytes32' }],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'passOfHolder',
    stateMutability: 'view',
    inputs: [{ name: '', type: 'address' }],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'mintPaused',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'bool' }],
  },
  {
    type: 'function',
    name: 'attestor',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'address' }],
  },
  {
    type: 'function',
    name: 'dailyMintLimit',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'uint256' }],
  },
  {
    type: 'function',
    name: 'mintedOnDay',
    stateMutability: 'view',
    inputs: [{ name: '', type: 'uint256' }],
    outputs: [{ name: '', type: 'uint256' }],
  },
] as const;

export class AttestorConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'AttestorConfigError';
  }
}

export interface SignHumanPassAttestationInput {
  attestorPrivateKey: Hex;
  chainId: number;
  verifyingContract: Address;
  to: Address;
  nullifierHash: Hex;
  nonce: bigint;
  deadline: bigint;
}

export interface SignedHumanPassAttestation {
  to: Address;
  nullifierHash: Hex;
  nonce: bigint;
  deadline: bigint;
  signature: Hex;
  humanPassAddress: Address;
  chainId: number;
}

export interface VerifyHumanPassAttestationInput {
  expectedAttestor: Address;
  chainId: number;
  verifyingContract: Address;
  to: Address;
  nullifierHash: Hex;
  nonce: bigint;
  deadline: bigint;
  signature: Hex;
}

export interface HumanPassOnChainState {
  /** Chain the RPC actually serves, not the configured one. */
  chainId: number;
  attestor: Address;
  /** Mints still allowed today, by the chain's own clock. */
  dailyMintsLeft: bigint;
  nonce: bigint;
  passOfNullifier: bigint;
  passOfHolder: bigint;
  mintPaused: boolean;
}

export interface ReadHumanPassStateInput {
  contractAddress: Address;
  rpcUrl: string;
  walletAddress: Address;
  nullifierHash: Hex;
}

export function normalizeWalletAddress(value: unknown): Address | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.toLowerCase() === ZERO_ADDRESS) return null;
  return isAddress(trimmed) ? getAddress(trimmed) : null;
}

export function deriveHumanPassNullifier(userId: string): Hex {
  const normalized = userId.trim().toLowerCase();
  if (!normalized) {
    throw new Error('userId is required to derive HumanPass nullifierHash');
  }
  return keccak256(
    encodePacked(['string', 'string'], [HUMAN_PASS_NULLIFIER_DOMAIN, normalized]),
  );
}

export function resolveHumanPassAddress(
  env: Record<string, string | undefined> = process.env,
): Address | null {
  return normalizeWalletAddress(
    env.NEXT_PUBLIC_HUMANPASS_ADDRESS || env.HUMANPASS_ADDRESS,
  );
}

export function resolveHumanPassChainId(
  env: Record<string, string | undefined> = process.env,
): number {
  const raw = Number(env.NEXT_PUBLIC_CHAIN_ID || RSK_TESTNET_CHAIN_ID);
  return Number.isFinite(raw) && raw > 0 ? Math.trunc(raw) : RSK_TESTNET_CHAIN_ID;
}

export function resolveHumanPassRpcUrl(
  chainId: number,
  env: Record<string, string | undefined> = process.env,
): string {
  if (chainId === RSK_TESTNET_CHAIN_ID) {
    return (
      env.RSK_TESTNET_RPC_URL?.trim() ||
      env.NEXT_PUBLIC_RSK_TESTNET_RPC_URL?.trim() ||
      DEFAULT_RSK_TESTNET_RPC_URL
    );
  }
  if (chainId === HARDHAT_CHAIN_ID) {
    return env.HARDHAT_RPC_URL?.trim() || 'http://127.0.0.1:8545';
  }
  return (
    env.UTP_ALPHA_RPC_URL?.trim() ||
    env.NEXT_PUBLIC_UTP_ALPHA_RPC_URL?.trim() ||
    DEFAULT_UTP_ALPHA_RPC_URL
  );
}

export function resolveAttestorPrivateKey(
  env: Record<string, string | undefined> = process.env,
): Hex {
  const raw = env.HUMANPASS_ATTESTOR_PRIVATE_KEY?.trim();
  if (!raw || !PRIVATE_KEY_RE.test(raw)) {
    throw new AttestorConfigError('HumanPass attestor is not configured');
  }
  return raw as Hex;
}

export function resolveAttestorAccount(
  env: Record<string, string | undefined> = process.env,
): PrivateKeyAccount {
  const key = resolveAttestorPrivateKey(env);
  try {
    return privateKeyToAccount(key);
  } catch {
    throw new AttestorConfigError('HumanPass attestor key is invalid');
  }
}

export function computeAttestationDeadline(
  nowSeconds = Math.floor(Date.now() / 1000),
  ttlSeconds = DEFAULT_ATTESTATION_TTL_SECONDS,
): bigint {
  const clamped = Math.min(
    Math.max(Math.trunc(ttlSeconds), MIN_ATTESTATION_TTL_SECONDS),
    MAX_ATTESTATION_TTL_SECONDS,
  );
  return BigInt(Math.trunc(nowSeconds) + clamped);
}

export async function signHumanPassAttestation(
  input: SignHumanPassAttestationInput,
): Promise<SignedHumanPassAttestation> {
  if (!PRIVATE_KEY_RE.test(input.attestorPrivateKey)) {
    throw new AttestorConfigError('HumanPass attestor key is invalid');
  }
  const to = normalizeWalletAddress(input.to);
  const humanPassAddress = normalizeWalletAddress(input.verifyingContract);
  if (!to || !humanPassAddress) {
    throw new Error('Invalid recipient or HumanPass contract address');
  }

  const account = privateKeyToAccount(input.attestorPrivateKey);
  const signature = await account.signTypedData({
    domain: {
      name: HUMAN_PASS_EIP712_DOMAIN_NAME,
      version: HUMAN_PASS_EIP712_DOMAIN_VERSION,
      chainId: input.chainId,
      verifyingContract: humanPassAddress,
    },
    types: HUMAN_PASS_EIP712_TYPES,
    primaryType: 'Mint',
    message: {
      to,
      nullifierHash: input.nullifierHash,
      nonce: input.nonce,
      deadline: input.deadline,
    },
  });

  return {
    to,
    nullifierHash: input.nullifierHash,
    nonce: input.nonce,
    deadline: input.deadline,
    signature,
    humanPassAddress,
    chainId: input.chainId,
  };
}

export async function verifyHumanPassAttestation(
  input: VerifyHumanPassAttestationInput,
): Promise<boolean> {
  const to = normalizeWalletAddress(input.to);
  const verifyingContract = normalizeWalletAddress(input.verifyingContract);
  const expected = normalizeWalletAddress(input.expectedAttestor);
  if (!to || !verifyingContract || !expected) return false;

  try {
    const recovered = await recoverTypedDataAddress({
      domain: {
        name: HUMAN_PASS_EIP712_DOMAIN_NAME,
        version: HUMAN_PASS_EIP712_DOMAIN_VERSION,
        chainId: input.chainId,
        verifyingContract,
      },
      types: HUMAN_PASS_EIP712_TYPES,
      primaryType: 'Mint',
      message: {
        to,
        nullifierHash: input.nullifierHash,
        nonce: input.nonce,
        deadline: input.deadline,
      },
      signature: input.signature,
    });
    return recovered.toLowerCase() === expected.toLowerCase();
  } catch {
    return false;
  }
}

export async function readHumanPassOnChainState(
  input: ReadHumanPassStateInput,
): Promise<HumanPassOnChainState> {
  const client = createPublicClient({
    transport: http(input.rpcUrl, { timeout: 8_000 }),
  });

  const contract = { address: input.contractAddress, abi: HUMAN_PASS_ABI } as const;
  const { timestamp } = await client.getBlock();

  const [
    chainId,
    attestor,
    dailyMintLimit,
    mintedToday,
    nonce,
    passOfNullifier,
    passOfHolder,
    mintPaused,
  ] = await Promise.all([
    client.getChainId(),
    client.readContract({ ...contract, functionName: 'attestor' }),
    client.readContract({ ...contract, functionName: 'dailyMintLimit' }),
    client.readContract({ ...contract, functionName: 'mintedOnDay', args: [timestamp / SECONDS_PER_DAY] }),
    client.readContract({
      address: input.contractAddress,
      abi: HUMAN_PASS_ABI,
      functionName: 'mintNonce',
      args: [input.nullifierHash],
    }),
    client.readContract({
      address: input.contractAddress,
      abi: HUMAN_PASS_ABI,
      functionName: 'passOfNullifier',
      args: [input.nullifierHash],
    }),
    client.readContract({
      address: input.contractAddress,
      abi: HUMAN_PASS_ABI,
      functionName: 'passOfHolder',
      args: [input.walletAddress],
    }),
    client.readContract({
      address: input.contractAddress,
      abi: HUMAN_PASS_ABI,
      functionName: 'mintPaused',
    }),
  ]);

  return {
    chainId,
    attestor,
    dailyMintsLeft: dailyMintLimit - mintedToday,
    nonce,
    passOfNullifier,
    passOfHolder,
    mintPaused,
  };
}
