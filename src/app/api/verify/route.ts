import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import {
  VOTE_ANCHOR_CHAIN_ID,
  VOTE_ANCHOR_EXPLORER_BASE,
  computeTallyHash,
  readOnChainAnchor,
} from '@/lib/voteAnchor';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function normalizeHexHash(raw: unknown): string | null {
  if (typeof raw !== 'string' || raw.length === 0) return null;
  if (raw.startsWith('\\x')) return `0x${raw.slice(2)}`;
  if (raw.startsWith('0x')) return raw;
  return `0x${raw}`;
}

interface AnchorReceipt {
  epoch: number;
  txHash: string;
  blockNumber: number | null;
  anchoredAt: string;
  explorerUrl: string;
}

async function loadLatestAnchorReceipt(ballotId: string): Promise<AnchorReceipt | null> {
  try {
    const baseQuery = supabase
      .from('vote_anchors')
      .select('epoch, tx_hash, block_number, anchored_at')
      .eq('ballot_id', ballotId);

    if (typeof baseQuery?.eq !== 'function') {
      return null;
    }

    const chainQuery = baseQuery.eq('chain_id', VOTE_ANCHOR_CHAIN_ID);
    if (typeof chainQuery?.order !== 'function') {
      return null;
    }

    const { data, error } = await chainQuery
      .order('epoch', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error || !data) return null;
    const row = data as {
      epoch: number;
      tx_hash: string;
      block_number: number | null;
      anchored_at: string;
    };
    return {
      epoch: Number(row.epoch),
      txHash: row.tx_hash,
      blockNumber: row.block_number !== null ? Number(row.block_number) : null,
      anchoredAt: row.anchored_at,
      explorerUrl: `${VOTE_ANCHOR_EXPLORER_BASE}/tx/${row.tx_hash}`,
    };
  } catch {
    return null;
  }
}

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const ballotId = searchParams.get('ballotId')?.trim() ?? '';

    if (!UUID_RE.test(ballotId)) {
      return NextResponse.json(
        { error: 'ballotId must be a valid UUID' },
        { status: 400 },
      );
    }

    const { data: ballot, error: ballotError } = await supabase
      .from('civic_proposals')
      .select('id, title, category, status, head_hash, created_at, closes_at')
      .eq('id', ballotId)
      .neq('status', 'draft')
      .maybeSingle();

    if (ballotError) {
      console.error('verify ballot fetch failed', {
        code: (ballotError as { code?: string }).code,
      });
      return NextResponse.json({ error: 'Failed to load ballot' }, { status: 500 });
    }

    if (!ballot) {
      return NextResponse.json({ error: 'Ballot not found' }, { status: 404 });
    }

    const [chainRes, talliesRes, optionsRes, onChain, latestReceipt] = await Promise.all([
      supabase.rpc('verify_ballot_chain', { p_ballot_id: ballotId }),
      supabase.rpc('verify_tallies', { p_ballot_id: ballotId }),
      supabase
        .from('civic_proposal_options')
        .select('id, option_key, option_text, vote_count')
        .eq('proposal_id', ballotId),
      readOnChainAnchor(ballotId),
      loadLatestAnchorReceipt(ballotId),
    ]);

    if (chainRes.error || talliesRes.error || optionsRes.error) {
      console.error('verify rpc or options fetch failed', {
        chainCode: (chainRes.error as { code?: string } | null)?.code,
        talliesCode: (talliesRes.error as { code?: string } | null)?.code,
        optionsCode: (optionsRes.error as { code?: string } | null)?.code,
      });
      return NextResponse.json(
        { error: optionsRes.error ? 'Failed to load ballot tallies' : 'Verification RPC failed' },
        { status: 500 },
      );
    }

    const options = (optionsRes.data ?? []) as Array<{
      id: string;
      option_key: string;
      option_text: string;
      vote_count: number;
    }>;

    const totalVotes = options.reduce((sum, opt) => sum + (opt.vote_count ?? 0), 0);
    const headHash = normalizeHexHash(ballot.head_hash);

    const anchorStatus: 'anchored' | 'not_yet_anchored' | 'rpc_error' | 'pending_deployment' =
      !onChain.configured
        ? 'pending_deployment'
        : onChain.rpcError
          ? 'rpc_error'
          : onChain.anchor && onChain.latestEpoch > 0
            ? 'anchored'
            : 'not_yet_anchored';

    const matchesCurrentHead =
      onChain.anchor && headHash
        ? onChain.anchor.headHash.toLowerCase() === headHash.toLowerCase()
        : null;

    const matchesCurrentVoteCount = onChain.anchor
      ? onChain.anchor.voteCount === totalVotes
      : null;

    const currentTallyHash = computeTallyHash(ballotId, options);
    const matchesCurrentTally = onChain.anchor
      ? onChain.anchor.tallyHash.toLowerCase() === currentTallyHash.toLowerCase()
      : null;

    let ledgerComparison: 'matches' | 'new_activity_pending' | 'mismatch' | null = null;
    if (onChain.anchor) {
      if (matchesCurrentHead && matchesCurrentVoteCount && matchesCurrentTally) {
        ledgerComparison = 'matches';
      } else if (
        totalVotes < onChain.anchor.voteCount ||
        (matchesCurrentHead && (!matchesCurrentVoteCount || !matchesCurrentTally))
      ) {
        ledgerComparison = 'mismatch';
      } else {
        ledgerComparison = 'new_activity_pending';
      }
    }

    return NextResponse.json({
      ballot: {
        id: ballot.id,
        title: ballot.title,
        category: ballot.category,
        status: ballot.status,
        created_at: ballot.created_at,
        closes_at: ballot.closes_at,
      },
      verification: {
        chainValid: Boolean(chainRes.data),
        talliesValid: Boolean(talliesRes.data),
        headHash,
        totalVotes,
        verifiedAt: new Date().toISOString(),
      },
      options,
      anchor: {
        contractName: 'VoteAnchor',
        network: 'Rootstock Testnet (Chain 31)',
        chainId: VOTE_ANCHOR_CHAIN_ID,
        contractAddress: onChain.contractAddress,
        contractExplorerUrl: onChain.contractAddress
          ? `${VOTE_ANCHOR_EXPLORER_BASE}/address/${onChain.contractAddress}`
          : null,
        ballotIdBytes32: onChain.ballotIdBytes32,
        status: anchorStatus,
        latestEpoch: onChain.latestEpoch,
        onChain: onChain.anchor,
        matchesCurrentHead,
        matchesCurrentVoteCount,
        matchesCurrentTally,
        ledgerComparison,
        latestReceipt,
        rpcError: onChain.rpcError,
        pqIntegrity:
          'SHA-256 append-only hash chain anchored via hash-based on-chain commitments (post-quantum collision resistant).',
      },
    });
  } catch (err) {
    console.error('verify handler failed', err);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
