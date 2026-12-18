import { timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import type { Hex } from 'viem';
import {
  VOTE_ANCHOR_CHAIN_ID,
  ballotIdToBytes32,
  computeMerkleRoot,
  computeTallyHash,
  normalizeBytes32,
  readOnChainAnchor,
  readOnChainReceipt,
  resolveVoteAnchorAddress,
  writeOnChainAnchor,
} from '@/lib/voteAnchor';

export const runtime = 'nodejs';
export const maxDuration = 60;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DEFAULT_LIMIT = 2;
const MAX_LIMIT = 10;
const TX_TIME_BUDGET_MS = 38_000;
const BALLOTS_PAGE_SIZE = 500;
const EVENTS_PAGE_SIZE = 1000;

interface BallotRow {
  id: string;
  title: string;
  status: string;
  head_hash: string | null;
  bill_content_sha256: string | null;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function loadAllBallots(db: any, singleBallotId: string | null): Promise<{ data: BallotRow[] | null; error: unknown }> {
  const all: BallotRow[] = [];
  for (let offset = 0; ; offset += BALLOTS_PAGE_SIZE) {
    let query = db
      .from('civic_proposals')
      .select('id, title, status, head_hash, bill_content_sha256')
      .neq('status', 'draft')
      .order('created_at', { ascending: true });

    if (singleBallotId) {
      query = query.eq('id', singleBallotId);
    }

    const canRange = !singleBallotId && typeof query?.range === 'function';
    const { data, error } = canRange
      ? await query.range(offset, offset + BALLOTS_PAGE_SIZE - 1)
      : await query;

    if (error) return { data: null, error };
    const page = (data ?? []) as BallotRow[];
    all.push(...page);
    if (!canRange || page.length < BALLOTS_PAGE_SIZE) break;
  }
  return { data: all, error: null };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function loadAllVoteEventHashes(db: any, ballotId: string): Promise<{ data: Array<{ row_hash: string }> | null; error: unknown }> {
  const all: Array<{ row_hash: string }> = [];
  for (let offset = 0; ; offset += EVENTS_PAGE_SIZE) {
    const query = db
      .from('vote_events')
      .select('row_hash')
      .eq('ballot_id', ballotId)
      .order('seq', { ascending: true });

    const canRange = typeof query?.range === 'function';
    const { data, error } = canRange
      ? await query.range(offset, offset + EVENTS_PAGE_SIZE - 1)
      : await query;

    if (error) return { data: null, error };
    const page = (data ?? []) as Array<{ row_hash: string }>;
    all.push(...page);
    if (!canRange || page.length < EVENTS_PAGE_SIZE) break;
  }
  return { data: all, error: null };
}

function isAuthorized(headerValue: string | null, secret: string): boolean {
  if (!headerValue) return false;
  const expected = `Bearer ${secret}`;
  const a = Buffer.from(headerValue, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

interface AnchorBallotResult {
  ballotId: string;
  status:
    | 'anchored'
    | 'dry_run'
    | 'skipped_no_votes'
    | 'skipped_unchanged'
    | 'skipped_integrity_failed'
    | 'skipped_time_budget'
    | 'error';
  epoch?: number;
  txHash?: string;
  blockNumber?: number | null;
  confirmed?: boolean;
  voteCount?: number;
  headHash?: string;
  tallyHash?: string;
  merkleRoot?: string;
  error?: string;
}

/**
 * Anchors active/closed ballot hash chains, tallies, and Merkle roots to
 * VoteAnchor.sol on Rootstock Testnet (Chain 31), recording receipts in
 * public.vote_anchors. Called daily by Vercel Cron (GET, 0 10 * * *) or
 * manually (POST), both with `Authorization: Bearer $CRON_SECRET`.
 */
async function handle(req: Request) {
  const startedAt = Date.now();
  const secret = process.env.CRON_SECRET;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const contractAddress = resolveVoteAnchorAddress();
  const privateKey = process.env.VOTE_ANCHOR_PRIVATE_KEY?.trim();

  const url = new URL(req.url);
  const dryRun = url.searchParams.get('dryRun') === '1' || url.searchParams.get('dryRun') === 'true';

  if (!secret || !serviceKey || !supabaseUrl || !contractAddress || (!dryRun && !privateKey)) {
    return NextResponse.json(
      { message: 'Vote anchoring is not configured' },
      { status: 503 },
    );
  }

  if (!isAuthorized(req.headers.get('authorization'), secret)) {
    return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
  }

  const singleBallotId = url.searchParams.get('ballotId')?.trim() || null;
  if (singleBallotId && !UUID_RE.test(singleBallotId)) {
    return NextResponse.json({ message: 'ballotId must be a valid UUID' }, { status: 400 });
  }

  const limitParam = Number(url.searchParams.get('limit') ?? DEFAULT_LIMIT);
  const limit = Number.isFinite(limitParam) && limitParam >= 1
    ? Math.min(Math.floor(limitParam), MAX_LIMIT)
    : DEFAULT_LIMIT;

  const db = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: ballots, error: ballotsError } = await loadAllBallots(db, singleBallotId);
  if (ballotsError) {
    console.error('anchor ballot query failed', {
      code: (ballotsError as { code?: string }).code,
    });
    return NextResponse.json({ message: 'Failed to load ballots' }, { status: 500 });
  }

  const results: AnchorBallotResult[] = [];
  let txSentCount = 0;

  for (const ballot of ballots ?? []) {
    if (!dryRun && txSentCount >= limit) break;
    if (!dryRun && txSentCount > 0 && Date.now() - startedAt > TX_TIME_BUDGET_MS) {
      results.push({ ballotId: ballot.id, status: 'skipped_time_budget' });
      break;
    }

    try {
      const [optionsRes, latestDbAnchorRes] = await Promise.all([
        db
          .from('civic_proposal_options')
          .select('option_key, vote_count')
          .eq('proposal_id', ballot.id),
        db
          .from('vote_anchors')
          .select('id, epoch, tx_hash, block_number, head_hash, tally_hash, vote_count')
          .eq('ballot_id', ballot.id)
          .eq('chain_id', VOTE_ANCHOR_CHAIN_ID)
          .order('epoch', { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);

      if (optionsRes.error || latestDbAnchorRes.error) {
        results.push({
          ballotId: ballot.id,
          status: 'error',
          error: 'Failed to load ballot options or previous anchor',
        });
        continue;
      }

      const options = (optionsRes.data ?? []) as Array<{
        option_key: string;
        vote_count: number;
      }>;
      const totalVotes = options.reduce((sum, opt) => sum + (opt.vote_count ?? 0), 0);
      if (totalVotes === 0) {
        results.push({ ballotId: ballot.id, status: 'skipped_no_votes', voteCount: 0 });
        continue;
      }

      const headHash = normalizeBytes32(ballot.head_hash);
      const tallyHash = computeTallyHash(ballot.id, options);
      const billContentHash = normalizeBytes32(ballot.bill_content_sha256);

      const prevAnchor = latestDbAnchorRes.data as {
        id?: string;
        epoch: number;
        tx_hash?: string;
        block_number?: number | null;
        head_hash: string;
        tally_hash: string;
        vote_count: number;
      } | null;

      let reconciledBlock: number | null | undefined = prevAnchor?.block_number;
      let prevReverted = false;

      // Reconcile any pending receipt even when new votes have arrived so older
      // vote_anchors rows do not stay permanently unconfirmed in the database.
      if (!dryRun && prevAnchor && prevAnchor.block_number === null && prevAnchor.tx_hash) {
        const onChainReceipt = await readOnChainReceipt(prevAnchor.tx_hash as Hex);
        if (onChainReceipt.status === 'confirmed' && onChainReceipt.blockNumber !== null) {
          reconciledBlock = onChainReceipt.blockNumber;
          const updatePayload: Record<string, unknown> = {
            block_number: onChainReceipt.blockNumber,
          };
          if (onChainReceipt.anchoredAtIso) {
            updatePayload.anchored_at = onChainReceipt.anchoredAtIso;
          }
          const anchorsTable = db.from('vote_anchors');
          if (prevAnchor.id && typeof anchorsTable?.update === 'function') {
            await anchorsTable.update(updatePayload).eq('id', prevAnchor.id);
          }
        } else if (onChainReceipt.status === 'reverted') {
          prevReverted = true;
        }
      }

      if (
        prevAnchor &&
        !prevReverted &&
        prevAnchor.head_hash.toLowerCase() === headHash.toLowerCase() &&
        prevAnchor.tally_hash.toLowerCase() === tallyHash.toLowerCase() &&
        Number(prevAnchor.vote_count) === totalVotes
      ) {
        results.push({
          ballotId: ballot.id,
          status: 'skipped_unchanged',
          epoch: prevAnchor.epoch,
          ...(prevAnchor.tx_hash ? { txHash: prevAnchor.tx_hash } : {}),
          ...(reconciledBlock !== undefined ? { blockNumber: reconciledBlock } : {}),
          voteCount: totalVotes,
        });
        continue;
      }

      const [chainRes, talliesRes, eventsRes] = await Promise.all([
        db.rpc('verify_ballot_chain', { p_ballot_id: ballot.id }),
        db.rpc('verify_tallies', { p_ballot_id: ballot.id }),
        loadAllVoteEventHashes(db, ballot.id),
      ]);

      if (
        chainRes.error ||
        talliesRes.error ||
        !Boolean(chainRes.data) ||
        !Boolean(talliesRes.data)
      ) {
        results.push({
          ballotId: ballot.id,
          status: 'skipped_integrity_failed',
          error: 'Off-chain chain or tally verification failed',
        });
        continue;
      }

      if (eventsRes.error) {
        results.push({
          ballotId: ballot.id,
          status: 'error',
          error: 'Failed to load vote_events for Merkle root',
        });
        continue;
      }

      const rowHashes = ((eventsRes.data ?? []) as Array<{ row_hash: string }>).map((e) =>
        normalizeBytes32(e.row_hash),
      );
      const latestRowHash = rowHashes[rowHashes.length - 1];
      if (!latestRowHash || latestRowHash.toLowerCase() !== headHash.toLowerCase()) {
        results.push({
          ballotId: ballot.id,
          status: 'skipped_integrity_failed',
          error: 'Snapshot mismatch between ballot head_hash and vote_events; will retry next run',
        });
        continue;
      }
      const merkleRoot = computeMerkleRoot(rowHashes);
      const ballotIdBytes32 = ballotIdToBytes32(ballot.id);

      const onChain = await readOnChainAnchor(ballot.id, { contractAddress });
      if (onChain.rpcError) {
        results.push({
          ballotId: ballot.id,
          status: 'error',
          error: `RPC read failed: ${onChain.rpcError}`,
        });
        continue;
      }

      if (
        onChain.anchor &&
        onChain.anchor.headHash.toLowerCase() === headHash.toLowerCase() &&
        onChain.anchor.tallyHash.toLowerCase() === tallyHash.toLowerCase() &&
        onChain.anchor.merkleRoot.toLowerCase() === merkleRoot.toLowerCase() &&
        onChain.anchor.voteCount === totalVotes
      ) {
        results.push({
          ballotId: ballot.id,
          status: 'skipped_unchanged',
          epoch: onChain.latestEpoch,
          voteCount: totalVotes,
        });
        continue;
      }

      const nextEpoch = Math.max(prevAnchor?.epoch ?? 0, onChain.latestEpoch) + 1;

      if (dryRun) {
        results.push({
          ballotId: ballot.id,
          status: 'dry_run',
          epoch: nextEpoch,
          voteCount: totalVotes,
          headHash,
          tallyHash,
          merkleRoot,
        });
        continue;
      }

      const receipt = await writeOnChainAnchor({
        contractAddress,
        privateKey: privateKey!,
        ballotIdBytes32,
        epoch: nextEpoch,
        billContentHash,
        headHash,
        tallyHash,
        merkleRoot,
        voteCount: totalVotes,
      });

      const { error: insertError } = await db.from('vote_anchors').insert({
        ballot_id: ballot.id,
        epoch: nextEpoch,
        chain_id: VOTE_ANCHOR_CHAIN_ID,
        contract_address: contractAddress,
        tx_hash: receipt.txHash,
        block_number: receipt.blockNumber,
        ballot_id_bytes32: ballotIdBytes32,
        bill_content_hash: billContentHash,
        head_hash: headHash,
        tally_hash: tallyHash,
        merkle_root: merkleRoot,
        vote_count: totalVotes,
        anchored_at: receipt.anchoredAtIso,
      });

      if (insertError) {
        console.error('vote_anchors insert failed after on-chain tx', {
          ballotId: ballot.id,
          epoch: nextEpoch,
          txHash: receipt.txHash,
          code: (insertError as { code?: string }).code,
        });
        results.push({
          ballotId: ballot.id,
          status: 'error',
          epoch: nextEpoch,
          txHash: receipt.txHash,
          blockNumber: receipt.blockNumber,
          error: 'On-chain tx succeeded, but DB receipt insert failed',
        });
        txSentCount += 1;
        continue;
      }

      txSentCount += 1;
      results.push({
        ballotId: ballot.id,
        status: 'anchored',
        epoch: nextEpoch,
        txHash: receipt.txHash,
        blockNumber: receipt.blockNumber,
        confirmed: receipt.confirmed ?? receipt.blockNumber !== null,
        voteCount: totalVotes,
        headHash,
        tallyHash,
        merkleRoot,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unexpected anchor error';
      results.push({ ballotId: ballot.id, status: 'error', error: message });
    }
  }

  const anchored = results.filter((r) => r.status === 'anchored').length;
  const skipped = results.filter((r) => r.status.startsWith('skipped_')).length;
  const failed = results.filter((r) => r.status === 'error').length;

  return NextResponse.json({
    contractAddress,
    chainId: VOTE_ANCHOR_CHAIN_ID,
    dryRun,
    anchored,
    skipped,
    failed,
    results,
  });
}

export const GET = handle;
export const POST = handle;
