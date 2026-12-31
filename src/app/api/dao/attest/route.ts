import { NextRequest, NextResponse } from 'next/server';
import { privateKeyToAccount } from 'viem/accounts';
import { requireUser } from '@/lib/supabaseAuth/requireUser';
import { createUserScopedClient } from '@/lib/supabaseAuth/userClient';
import { readJsonBody, rpcErrorResponse } from '@/lib/api/social';
import { guardRequest } from '@/lib/edgeGuard';
import {
  AttestorConfigError,
  computeAttestationDeadline,
  deriveHumanPassNullifier,
  normalizeWalletAddress,
  readHumanPassOnChainState,
  resolveAttestorPrivateKey,
  resolveHumanPassAddress,
  resolveHumanPassChainId,
  resolveHumanPassRpcUrl,
  signHumanPassAttestation,
  type HumanPassOnChainState,
} from '@/lib/dao/humanPassAttestation';

interface ApprovalRow {
  user_id: string;
  status: 'pending' | 'approved' | 'revoked';
  attested_at: string | null;
}

/**
 * Returns the error to send if the contract would reject this mint, or null.
 * Each tester gets one attestation, so this must run before the claim is recorded.
 */
function mintBlocker(
  onChain: HumanPassOnChainState,
  expected: { chainId: number; attestor: string },
): NextResponse | null {
  if (onChain.chainId !== expected.chainId || onChain.attestor !== expected.attestor) {
    console.error('HumanPass signing config does not match the contract', {
      expected,
      actual: { chainId: onChain.chainId, attestor: onChain.attestor },
    });
    return NextResponse.json({ message: 'HumanPass minting is not configured correctly' }, { status: 503 });
  }
  if (onChain.mintPaused) {
    return NextResponse.json({ message: 'HumanPass minting is currently paused on-chain' }, { status: 503 });
  }
  if (onChain.passOfNullifier !== BigInt(0) || onChain.passOfHolder !== BigInt(0)) {
    return NextResponse.json({ message: 'A live HumanPass already exists for this tester or wallet' }, { status: 409 });
  }
  if (onChain.dailyMintsLeft <= BigInt(0)) {
    return NextResponse.json({ message: 'Today’s HumanPass limit is reached; try again tomorrow (UTC)' }, { status: 429 });
  }
  return null;
}

/**
 * POST /api/dao/attest { walletAddress }
 * Issues a single short-lived EIP-712 HumanPass mint attestation for an approved
 * alpha tester. Unapproved requests return 403; repeat requests return 409;
 * missing attestor key or contract address fails closed with 503.
 */
export async function POST(req: NextRequest) {
  const blocked = await guardRequest(req, 'vote');
  if (blocked) return blocked;

  const auth = await requireUser(req);
  if ('error' in auth) return auth.error;

  const body = await readJsonBody(req);
  const walletAddress = normalizeWalletAddress(body?.walletAddress);
  if (!walletAddress) {
    return NextResponse.json({ message: 'Valid non-zero EVM walletAddress is required' }, { status: 400 });
  }

  const humanPassAddress = resolveHumanPassAddress();
  if (!humanPassAddress) {
    return NextResponse.json({ message: 'HumanPass contract is not configured' }, { status: 503 });
  }

  let attestorPrivateKey: `0x${string}`;
  try {
    attestorPrivateKey = resolveAttestorPrivateKey();
  } catch (err) {
    if (err instanceof AttestorConfigError) {
      return NextResponse.json({ message: err.message }, { status: 503 });
    }
    throw err;
  }

  const db = createUserScopedClient(auth.accessToken);
  const { data: approvalData, error: readErr } = await db
    .from('alpha_tester_approvals')
    .select('user_id, status, attested_at')
    .eq('user_id', auth.user.id)
    .maybeSingle();

  if (readErr) {
    return rpcErrorResponse(readErr, 'read_alpha_tester_approval');
  }

  const approval = approvalData as ApprovalRow | null;
  if (!approval || approval.status !== 'approved') {
    return NextResponse.json(
      { message: 'Account is not approved for an alpha HumanPass' },
      { status: 403 },
    );
  }
  if (approval.attested_at !== null) {
    return NextResponse.json(
      { message: 'HumanPass attestation was already issued for this account' },
      { status: 409 },
    );
  }

  const chainId = resolveHumanPassChainId();
  const rpcUrl = resolveHumanPassRpcUrl(chainId);
  const nullifierHash = deriveHumanPassNullifier(auth.user.id);

  let onChain: Awaited<ReturnType<typeof readHumanPassOnChainState>>;
  try {
    onChain = await readHumanPassOnChainState({
      contractAddress: humanPassAddress,
      rpcUrl,
      walletAddress,
      nullifierHash,
    });
  } catch (err) {
    console.error('HumanPass on-chain state check failed', {
      chainId,
      error: err instanceof Error ? err.message : 'unknown',
    });
    return NextResponse.json(
      { message: 'Unable to verify on-chain HumanPass state; try again later' },
      { status: 503 },
    );
  }

  const attestor = privateKeyToAccount(attestorPrivateKey).address;
  const notMintable = mintBlocker(onChain, { chainId, attestor });
  if (notMintable) return notMintable;

  const deadline = computeAttestationDeadline();
  const signed = await signHumanPassAttestation({
    attestorPrivateKey,
    chainId,
    verifyingContract: humanPassAddress,
    to: walletAddress,
    nullifierHash,
    nonce: onChain.nonce,
    deadline,
  });

  const { error: claimErr } = await db.rpc('claim_alpha_tester_attestation', {
    p_wallet_address: signed.to,
    p_nullifier_hash: signed.nullifierHash,
  });
  if (claimErr) {
    if (claimErr.code === '23505') {
      return NextResponse.json(
        { message: 'HumanPass attestation was already issued or wallet is bound to another tester' },
        { status: 409 },
      );
    }
    return rpcErrorResponse(claimErr, 'claim_alpha_tester_attestation');
  }

  return NextResponse.json({
    to: signed.to,
    nullifierHash: signed.nullifierHash,
    deadline: signed.deadline.toString(),
    nonce: signed.nonce.toString(),
    signature: signed.signature,
    humanPassAddress: signed.humanPassAddress,
    chainId: signed.chainId,
  });
}
