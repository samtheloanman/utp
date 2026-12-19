import { createHash } from 'node:crypto';
import {
  createPublicClient,
  createWalletClient,
  defineChain,
  http,
  isAddress,
  keccak256,
  toBytes,
  type Address,
  type Hex,
} from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { DEFAULT_RSK_TESTNET_RPC_URL, RSK_TESTNET_CHAIN_ID } from './contracts';

export const ZERO_BYTES32: Hex = `0x${'00'.repeat(32)}`;
export const VOTE_ANCHOR_CHAIN_ID = RSK_TESTNET_CHAIN_ID;
export const VOTE_ANCHOR_EXPLORER_BASE = 'https://explorer.testnet.rootstock.io';

export const VOTE_ANCHOR_ABI = [
  {
    type: 'function',
    name: 'anchor',
    stateMutability: 'nonpayable',
    inputs: [
      { name: 'ballotId', type: 'bytes32' },
      { name: 'epoch', type: 'uint32' },
      { name: 'billContentHash', type: 'bytes32' },
      { name: 'headHash', type: 'bytes32' },
      { name: 'tallyHash', type: 'bytes32' },
      { name: 'merkleRoot', type: 'bytes32' },
      { name: 'voteCount', type: 'uint64' },
    ],
    outputs: [],
  },
  {
    type: 'function',
    name: 'latestEpoch',
    stateMutability: 'view',
    inputs: [{ name: 'ballotId', type: 'bytes32' }],
    outputs: [{ name: '', type: 'uint32' }],
  },
  {
    type: 'function',
    name: 'isAnchored',
    stateMutability: 'view',
    inputs: [
      { name: 'ballotId', type: 'bytes32' },
      { name: 'epoch', type: 'uint32' },
    ],
    outputs: [{ name: '', type: 'bool' }],
  },
  {
    type: 'function',
    name: 'getAnchor',
    stateMutability: 'view',
    inputs: [
      { name: 'ballotId', type: 'bytes32' },
      { name: 'epoch', type: 'uint32' },
    ],
    outputs: [
      {
        name: '',
        type: 'tuple',
        components: [
          { name: 'billContentHash', type: 'bytes32' },
          { name: 'headHash', type: 'bytes32' },
          { name: 'tallyHash', type: 'bytes32' },
          { name: 'merkleRoot', type: 'bytes32' },
          { name: 'voteCount', type: 'uint64' },
          { name: 'anchoredAt', type: 'uint64' },
        ],
      },
    ],
  },
  {
    type: 'function',
    name: 'owner',
    stateMutability: 'view',
    inputs: [],
    outputs: [{ name: '', type: 'address' }],
  },
] as const;

export function makeRskTestnetChain(rpcUrl: string) {
  return defineChain({
    id: VOTE_ANCHOR_CHAIN_ID,
    name: 'Rootstock Testnet',
    nativeCurrency: { name: 'Testnet RBTC', symbol: 'tRBTC', decimals: 18 },
    rpcUrls: {
      default: { http: [rpcUrl] },
    },
    blockExplorers: {
      default: { name: 'Rootstock Testnet Explorer', url: VOTE_ANCHOR_EXPLORER_BASE },
    },
    testnet: true,
  });
}

export function resolveVoteAnchorAddress(
  env: Record<string, string | undefined> = process.env,
): Address | null {
  const raw = env.NEXT_PUBLIC_VOTE_ANCHOR_ADDRESS?.trim();
  if (!raw || raw === '0x0000000000000000000000000000000000000000') {
    return null;
  }
  return isAddress(raw) ? (raw as Address) : null;
}

export function resolveVoteAnchorRpcUrl(
  env: Record<string, string | undefined> = process.env,
): string {
  return (
    env.RSK_TESTNET_RPC_URL?.trim() ||
    env.NEXT_PUBLIC_RSK_TESTNET_RPC_URL?.trim() ||
    DEFAULT_RSK_TESTNET_RPC_URL
  );
}

export function ballotIdToBytes32(ballotId: string): Hex {
  return keccak256(toBytes(ballotId.trim().toLowerCase()));
}

const HEX64_RE = /^[0-9a-f]{64}$/i;

export function normalizeBytes32(raw: unknown): Hex {
  if (raw === null || raw === undefined) return ZERO_BYTES32;
  if (typeof raw !== 'string') {
    throw new Error('Expected hex string for bytes32 value');
  }
  const trimmed = raw.trim();
  if (trimmed.length === 0) return ZERO_BYTES32;
  let hex = trimmed;
  if (hex.startsWith('\\x')) hex = hex.slice(2);
  else if (hex.startsWith('0x') || hex.startsWith('0X')) hex = hex.slice(2);
  if (!HEX64_RE.test(hex)) {
    throw new Error(`Invalid bytes32 hex value (length ${hex.length})`);
  }
  return `0x${hex.toLowerCase()}` as Hex;
}

export function computeTallyHash(
  ballotId: string,
  options: ReadonlyArray<{ option_key: string; vote_count: number }>,
): Hex {
  const canonical = [...options]
    .sort((a, b) => a.option_key.localeCompare(b.option_key))
    .map((o) => `${o.option_key}:${o.vote_count ?? 0}`)
    .join('|');
  const payload = `${ballotId.trim().toLowerCase()}|${canonical}`;
  const digest = createHash('sha256').update(payload, 'utf8').digest('hex');
  return `0x${digest}` as Hex;
}

export function computeMerkleRoot(rowHashes: ReadonlyArray<Hex>): Hex {
  if (rowHashes.length === 0) return ZERO_BYTES32;
  let level: Buffer[] = rowHashes.map((h) => {
    const normalized = normalizeBytes32(h);
    return Buffer.from(normalized.slice(2), 'hex');
  });

  while (level.length > 1) {
    const next: Buffer[] = [];
    for (let i = 0; i < level.length; i += 2) {
      const left = level[i];
      const right = i + 1 < level.length ? level[i + 1] : left;
      const hash = createHash('sha256').update(left).update(right).digest();
      next.push(hash);
    }
    level = next;
  }

  return `0x${level[0].toString('hex')}` as Hex;
}

export interface OnChainAnchorData {
  epoch: number;
  billContentHash: Hex;
  headHash: Hex;
  tallyHash: Hex;
  merkleRoot: Hex;
  voteCount: number;
  anchoredAt: number;
  anchoredAtIso: string;
}

export interface OnChainAnchorReadResult {
  configured: boolean;
  contractAddress: Address | null;
  ballotIdBytes32: Hex;
  latestEpoch: number;
  anchor: OnChainAnchorData | null;
  rpcError: string | null;
}

export async function readOnChainAnchor(
  ballotId: string,
  opts?: { contractAddress?: string | null; rpcUrl?: string; timeoutMs?: number },
): Promise<OnChainAnchorReadResult> {
  const ballotIdBytes32 = ballotIdToBytes32(ballotId);
  const rawAddr =
    opts?.contractAddress !== undefined
      ? opts.contractAddress
      : process.env.NEXT_PUBLIC_VOTE_ANCHOR_ADDRESS;
  const contractAddress =
    rawAddr && isAddress(rawAddr.trim()) && rawAddr.trim() !== '0x0000000000000000000000000000000000000000'
      ? (rawAddr.trim() as Address)
      : null;

  if (!contractAddress) {
    return {
      configured: false,
      contractAddress: null,
      ballotIdBytes32,
      latestEpoch: 0,
      anchor: null,
      rpcError: null,
    };
  }

  const rpcUrl = opts?.rpcUrl || resolveVoteAnchorRpcUrl();
  const chain = makeRskTestnetChain(rpcUrl);

  try {
    const client = createPublicClient({
      chain,
      transport: http(rpcUrl, { timeout: opts?.timeoutMs ?? 8_000, retryCount: 1 }),
    });

    const latestEpochRaw = await client.readContract({
      address: contractAddress,
      abi: VOTE_ANCHOR_ABI,
      functionName: 'latestEpoch',
      args: [ballotIdBytes32],
    });

    const latestEpoch = Number(latestEpochRaw);
    if (!Number.isFinite(latestEpoch) || latestEpoch <= 0) {
      return {
        configured: true,
        contractAddress,
        ballotIdBytes32,
        latestEpoch: 0,
        anchor: null,
        rpcError: null,
      };
    }

    const stored = await client.readContract({
      address: contractAddress,
      abi: VOTE_ANCHOR_ABI,
      functionName: 'getAnchor',
      args: [ballotIdBytes32, latestEpoch],
    });

    const anchoredAtSec = Number(stored.anchoredAt);
    return {
      configured: true,
      contractAddress,
      ballotIdBytes32,
      latestEpoch,
      anchor: {
        epoch: latestEpoch,
        billContentHash: stored.billContentHash,
        headHash: stored.headHash,
        tallyHash: stored.tallyHash,
        merkleRoot: stored.merkleRoot,
        voteCount: Number(stored.voteCount),
        anchoredAt: anchoredAtSec,
        anchoredAtIso: new Date(anchoredAtSec * 1000).toISOString(),
      },
      rpcError: null,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'On-chain RPC read failed';
    return {
      configured: true,
      contractAddress,
      ballotIdBytes32,
      latestEpoch: 0,
      anchor: null,
      rpcError: message,
    };
  }
}

export interface WriteOnChainAnchorParams {
  contractAddress: Address;
  privateKey: string;
  rpcUrl?: string;
  ballotIdBytes32: Hex;
  epoch: number;
  billContentHash: Hex;
  headHash: Hex;
  tallyHash: Hex;
  merkleRoot: Hex;
  voteCount: number;
}

export interface WriteOnChainAnchorResult {
  txHash: Hex;
  blockNumber: number | null;
  anchoredAtIso: string;
  confirmed: boolean;
}

export interface OnChainReceiptResult {
  status: 'confirmed' | 'pending' | 'reverted';
  blockNumber: number | null;
  anchoredAtIso: string | null;
}

function isReceiptWaitTimeoutError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  return (
    err.name === 'WaitForTransactionReceiptTimeoutError' ||
    /timed out/i.test(err.message)
  );
}

function normalizePrivateKey(raw: string): Hex {
  const trimmed = raw.trim();
  const hex = trimmed.startsWith('0x') || trimmed.startsWith('0X') ? trimmed.slice(2) : trimmed;
  if (!HEX64_RE.test(hex)) {
    throw new Error('VOTE_ANCHOR_PRIVATE_KEY must be a 32-byte hex private key');
  }
  return `0x${hex}` as Hex;
}

export async function readOnChainReceipt(
  txHash: Hex,
  opts?: { rpcUrl?: string; timeoutMs?: number },
): Promise<OnChainReceiptResult> {
  const rpcUrl = opts?.rpcUrl || resolveVoteAnchorRpcUrl();
  const chain = makeRskTestnetChain(rpcUrl);

  try {
    const publicClient = createPublicClient({
      chain,
      transport: http(rpcUrl, { timeout: opts?.timeoutMs ?? 8_000, retryCount: 1 }),
    });

    const receipt = await publicClient.getTransactionReceipt({ hash: txHash });
    if (receipt.status !== 'success') {
      return {
        status: 'reverted',
        blockNumber: Number(receipt.blockNumber),
        anchoredAtIso: null,
      };
    }

    let anchoredAtIso: string | null = null;
    try {
      const block = await publicClient.getBlock({ blockNumber: receipt.blockNumber });
      anchoredAtIso = new Date(Number(block.timestamp) * 1000).toISOString();
    } catch {
      // Leave anchoredAtIso null if getBlock fails; caller preserves existing timestamp
    }

    return {
      status: 'confirmed',
      blockNumber: Number(receipt.blockNumber),
      anchoredAtIso,
    };
  } catch {
    return {
      status: 'pending',
      blockNumber: null,
      anchoredAtIso: null,
    };
  }
}

export async function writeOnChainAnchor(
  params: WriteOnChainAnchorParams,
): Promise<WriteOnChainAnchorResult> {
  const rpcUrl = params.rpcUrl || resolveVoteAnchorRpcUrl();
  const chain = makeRskTestnetChain(rpcUrl);
  const account = privateKeyToAccount(normalizePrivateKey(params.privateKey));

  const publicClient = createPublicClient({
    chain,
    transport: http(rpcUrl, { timeout: 15_000, retryCount: 1 }),
  });

  const walletClient = createWalletClient({
    account,
    chain,
    transport: http(rpcUrl, { timeout: 15_000, retryCount: 1 }),
  });

  const txHash = await walletClient.writeContract({
    address: params.contractAddress,
    abi: VOTE_ANCHOR_ABI,
    functionName: 'anchor',
    args: [
      params.ballotIdBytes32,
      params.epoch,
      params.billContentHash,
      params.headHash,
      params.tallyHash,
      params.merkleRoot,
      BigInt(params.voteCount),
    ],
  });

  let receipt;
  try {
    receipt = await publicClient.waitForTransactionReceipt({
      hash: txHash,
      timeout: 45_000,
    });
  } catch (err) {
    if (isReceiptWaitTimeoutError(err)) {
      return {
        txHash,
        blockNumber: null,
        anchoredAtIso: new Date().toISOString(),
        confirmed: false,
      };
    }
    throw err;
  }

  if (receipt.status !== 'success') {
    throw new Error(`VoteAnchor.anchor tx reverted: ${txHash}`);
  }

  let anchoredAtIso = new Date().toISOString();
  try {
    const block = await publicClient.getBlock({ blockNumber: receipt.blockNumber });
    anchoredAtIso = new Date(Number(block.timestamp) * 1000).toISOString();
  } catch {
    // Fall back to current timestamp if getBlock fails
  }

  return {
    txHash,
    blockNumber: Number(receipt.blockNumber),
    anchoredAtIso,
    confirmed: true,
  };
}
