-- On-chain ballot anchor receipts (VoteAnchor.sol on Rootstock Testnet / Chain 31).
--
-- Each row records a single append-only epoch anchored on-chain for a ballot in
-- civic_proposals. Writes happen exclusively via service_role from /api/anchor.
-- Public/authenticated callers can read anchors for any readable proposal.

CREATE TABLE IF NOT EXISTS public.vote_anchors (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    ballot_id uuid NOT NULL REFERENCES public.civic_proposals(id) ON DELETE CASCADE,
    epoch integer NOT NULL CHECK (epoch > 0),
    chain_id integer NOT NULL DEFAULT 31 CHECK (chain_id > 0),
    contract_address text NOT NULL CHECK (contract_address ~ '^0x[0-9a-fA-F]{40}$'),
    tx_hash text NOT NULL UNIQUE CHECK (tx_hash ~ '^0x[0-9a-fA-F]{64}$'),
    block_number bigint CHECK (block_number IS NULL OR block_number >= 0),
    ballot_id_bytes32 text NOT NULL CHECK (ballot_id_bytes32 ~ '^0x[0-9a-fA-F]{64}$'),
    bill_content_hash text NOT NULL CHECK (bill_content_hash ~ '^0x[0-9a-fA-F]{64}$'),
    head_hash text NOT NULL CHECK (head_hash ~ '^0x[0-9a-fA-F]{64}$'),
    tally_hash text NOT NULL CHECK (tally_hash ~ '^0x[0-9a-fA-F]{64}$'),
    merkle_root text NOT NULL CHECK (merkle_root ~ '^0x[0-9a-fA-F]{64}$'),
    vote_count bigint NOT NULL CHECK (vote_count >= 0),
    anchored_at timestamptz NOT NULL DEFAULT now(),
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (ballot_id, chain_id, epoch)
);

CREATE INDEX IF NOT EXISTS idx_vote_anchors_ballot_epoch
    ON public.vote_anchors (ballot_id, epoch DESC);

ALTER TABLE public.vote_anchors ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.vote_anchors FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.vote_anchors TO anon, authenticated;

DROP POLICY IF EXISTS "Vote anchors of readable proposals are readable" ON public.vote_anchors;
CREATE POLICY "Vote anchors of readable proposals are readable" ON public.vote_anchors
    FOR SELECT USING (
        EXISTS (SELECT 1 FROM public.civic_proposals p WHERE p.id = ballot_id)
    );
