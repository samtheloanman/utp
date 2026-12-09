import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function normalizeHexHash(raw: unknown): string | null {
  if (typeof raw !== 'string' || raw.length === 0) return null;
  if (raw.startsWith('\\x')) return `0x${raw.slice(2)}`;
  if (raw.startsWith('0x')) return raw;
  return `0x${raw}`;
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

    const [chainRes, talliesRes, optionsRes] = await Promise.all([
      supabase.rpc('verify_ballot_chain', { p_ballot_id: ballotId }),
      supabase.rpc('verify_tallies', { p_ballot_id: ballotId }),
      supabase
        .from('civic_proposal_options')
        .select('id, option_key, option_text, vote_count')
        .eq('proposal_id', ballotId),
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
    const anchorAddress = process.env.NEXT_PUBLIC_VOTE_ANCHOR_ADDRESS || null;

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
        headHash: normalizeHexHash(ballot.head_hash),
        totalVotes,
        verifiedAt: new Date().toISOString(),
      },
      options,
      anchor: {
        contractName: 'VoteAnchor',
        network: 'Rootstock Testnet (Chain 31)',
        contractAddress: anchorAddress,
        status: anchorAddress ? 'configured' : 'pending_deployment',
        pqIntegrity:
          'SHA-256 append-only hash chain anchored via hash-based on-chain commitments (post-quantum collision resistant).',
      },
    });
  } catch (err) {
    console.error('verify handler failed', err);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
