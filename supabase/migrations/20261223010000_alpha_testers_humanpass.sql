-- Alpha tester approvals and HumanPass attestation tracking (DAO relaunch Step C).
--
-- Rules enforced in PostgreSQL (not only in API handlers):
--   * One row per user (user_id UNIQUE).
--   * Users can read only their own approval row; moderators can read all rows.
--   * No direct INSERT/UPDATE/DELETE/TRUNCATE grants to anon or authenticated.
--   * All mutations go through SECURITY DEFINER functions that derive the caller
--     from auth.uid() and enforce public.is_moderator() for approve/revoke actions.
--   * Once attested (attested_at IS NOT NULL), repeat attestation claims fail with
--     unique_violation (23505 -> HTTP 409) until a moderator revokes and re-approves
--     the account for wallet recovery.

CREATE TABLE IF NOT EXISTS public.alpha_tester_approvals (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
    wallet_address text CHECK (wallet_address IS NULL OR wallet_address ~ '^0x[0-9a-fA-F]{40}$'),
    status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'revoked')),
    approved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
    approved_at timestamptz,
    revoked_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
    revoked_at timestamptz,
    -- Caller-supplied, so not UNIQUE: a constraint would let one tester reserve another's hash.
    -- HumanPass.sol enforces one live pass per nullifier.
    nullifier_hash text CHECK (nullifier_hash IS NULL OR nullifier_hash ~ '^0x[0-9a-fA-F]{64}$'),
    attested_at timestamptz,
    pass_tx_hash text UNIQUE CHECK (pass_tx_hash IS NULL OR pass_tx_hash ~ '^0x[0-9a-fA-F]{64}$'),
    notes text NOT NULL DEFAULT '' CHECK (length(notes) <= 500),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_alpha_tester_approvals_status_created
    ON public.alpha_tester_approvals (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_alpha_tester_approvals_approved_by
    ON public.alpha_tester_approvals (approved_by);

CREATE INDEX IF NOT EXISTS idx_alpha_tester_approvals_revoked_by
    ON public.alpha_tester_approvals (revoked_by);

CREATE UNIQUE INDEX IF NOT EXISTS idx_alpha_tester_approvals_active_wallet
    ON public.alpha_tester_approvals (lower(wallet_address))
    WHERE wallet_address IS NOT NULL AND status = 'approved';

ALTER TABLE public.alpha_tester_approvals ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.alpha_tester_approvals FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.alpha_tester_approvals TO authenticated;

DROP POLICY IF EXISTS "Users read their own alpha tester approval" ON public.alpha_tester_approvals;
CREATE POLICY "Users read their own alpha tester approval" ON public.alpha_tester_approvals
    FOR SELECT TO authenticated
    USING (user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "Moderators read all alpha tester approvals" ON public.alpha_tester_approvals;
CREATE POLICY "Moderators read all alpha tester approvals" ON public.alpha_tester_approvals
    FOR SELECT TO authenticated
    USING (public.is_moderator());

-- Self-request alpha tester access (creates or updates a pending row; never downgrades approved or resets revoked).
CREATE OR REPLACE FUNCTION public.request_alpha_tester_access(
    p_wallet_address text DEFAULT NULL,
    p_notes text DEFAULT ''
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
    v_uid uuid := (SELECT auth.uid());
    v_wallet text := nullif(btrim(coalesce(p_wallet_address, '')), '');
    v_notes text := left(btrim(coalesce(p_notes, '')), 500);
    v_row public.alpha_tester_approvals;
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'sign in required' USING ERRCODE = '28000';
    END IF;
    IF v_wallet IS NOT NULL AND v_wallet !~ '^0x[0-9a-fA-F]{40}$' THEN
        RAISE EXCEPTION 'invalid wallet address' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO v_row FROM public.alpha_tester_approvals a WHERE a.user_id = v_uid FOR UPDATE;
    IF FOUND THEN
        IF v_row.status = 'revoked' THEN
            RAISE EXCEPTION 'alpha tester access revoked' USING ERRCODE = '42501';
        END IF;
        IF v_row.status = 'approved' THEN
            RETURN to_jsonb(v_row);
        END IF;
        UPDATE public.alpha_tester_approvals a
           SET wallet_address = coalesce(v_wallet, a.wallet_address),
               notes = CASE WHEN v_notes <> '' THEN v_notes ELSE a.notes END,
               updated_at = now()
         WHERE a.user_id = v_uid
         RETURNING * INTO v_row;
        RETURN to_jsonb(v_row);
    END IF;

    INSERT INTO public.alpha_tester_approvals (user_id, wallet_address, status, notes)
    VALUES (v_uid, v_wallet, 'pending', v_notes)
    RETURNING * INTO v_row;
    RETURN to_jsonb(v_row);
END $$;

-- Moderator-only list of all alpha tester rows (joins public username only; no email PII).
CREATE OR REPLACE FUNCTION public.list_alpha_testers() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
BEGIN
    IF NOT public.is_moderator() THEN
        RAISE EXCEPTION 'moderators only' USING ERRCODE = '42501';
    END IF;
    RETURN coalesce((
        SELECT jsonb_agg(q) FROM (
            SELECT a.id,
                   a.user_id,
                   coalesce(nullif(btrim(up.username), ''), 'Member') AS username,
                   a.wallet_address,
                   a.status,
                   a.approved_by,
                   a.approved_at,
                   a.revoked_by,
                   a.revoked_at,
                   a.nullifier_hash,
                   a.attested_at,
                   a.pass_tx_hash,
                   a.notes,
                   a.created_at,
                   a.updated_at
              FROM public.alpha_tester_approvals a
              LEFT JOIN public.user_profiles up ON up.id = a.user_id
             ORDER BY CASE a.status WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END,
                      a.created_at DESC
             LIMIT 250
        ) q
    ), '[]'::jsonb);
END $$;

-- Moderator-only approve or revoke. Re-approving a revoked user clears attestation state
-- so they may mint one replacement pass after on-chain revoke(tokenId).
CREATE OR REPLACE FUNCTION public.set_alpha_tester_status(
    p_user_id uuid,
    p_status text,
    p_notes text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
    v_mod uuid := (SELECT auth.uid());
    v_existing public.alpha_tester_approvals;
    v_row public.alpha_tester_approvals;
    v_clean_notes text := CASE WHEN p_notes IS NULL THEN NULL ELSE left(btrim(p_notes), 500) END;
BEGIN
    IF NOT public.is_moderator() THEN
        RAISE EXCEPTION 'moderators only' USING ERRCODE = '42501';
    END IF;
    IF p_status NOT IN ('approved', 'revoked') THEN
        RAISE EXCEPTION 'status must be approved or revoked' USING ERRCODE = '22023';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM auth.users u WHERE u.id = p_user_id) THEN
        RAISE EXCEPTION 'user not found' USING ERRCODE = 'P0002';
    END IF;

    SELECT * INTO v_existing FROM public.alpha_tester_approvals a WHERE a.user_id = p_user_id FOR UPDATE;
    IF NOT FOUND THEN
        INSERT INTO public.alpha_tester_approvals (
            user_id,
            status,
            approved_by,
            approved_at,
            revoked_by,
            revoked_at,
            notes
        ) VALUES (
            p_user_id,
            p_status,
            CASE WHEN p_status = 'approved' THEN v_mod ELSE NULL END,
            CASE WHEN p_status = 'approved' THEN now() ELSE NULL END,
            CASE WHEN p_status = 'revoked' THEN v_mod ELSE NULL END,
            CASE WHEN p_status = 'revoked' THEN now() ELSE NULL END,
            coalesce(v_clean_notes, '')
        )
        RETURNING * INTO v_row;
        RETURN to_jsonb(v_row);
    END IF;

    IF p_status = 'approved' THEN
        UPDATE public.alpha_tester_approvals a
           SET status = 'approved',
               approved_by = v_mod,
               approved_at = now(),
               revoked_by = NULL,
               revoked_at = NULL,
               attested_at = CASE WHEN v_existing.status = 'revoked' THEN NULL ELSE a.attested_at END,
               pass_tx_hash = CASE WHEN v_existing.status = 'revoked' THEN NULL ELSE a.pass_tx_hash END,
               wallet_address = CASE WHEN v_existing.status = 'revoked' THEN NULL ELSE a.wallet_address END,
               notes = coalesce(v_clean_notes, a.notes),
               updated_at = now()
         WHERE a.user_id = p_user_id
         RETURNING * INTO v_row;
    ELSE
        UPDATE public.alpha_tester_approvals a
           SET status = 'revoked',
               revoked_by = v_mod,
               revoked_at = now(),
               notes = coalesce(v_clean_notes, a.notes),
               updated_at = now()
         WHERE a.user_id = p_user_id
         RETURNING * INTO v_row;
    END IF;

    RETURN to_jsonb(v_row);
END $$;

-- Atomically records a single attestation issuance for an approved tester.
-- Serialized with FOR UPDATE so concurrent requests cannot both succeed.
CREATE OR REPLACE FUNCTION public.claim_alpha_tester_attestation(
    p_wallet_address text,
    p_nullifier_hash text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
    v_uid uuid := (SELECT auth.uid());
    v_wallet text := btrim(coalesce(p_wallet_address, ''));
    v_nullifier text := lower(btrim(coalesce(p_nullifier_hash, '')));
    v_row public.alpha_tester_approvals;
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'sign in required' USING ERRCODE = '28000';
    END IF;
    IF v_wallet !~ '^0x[0-9a-fA-F]{40}$' THEN
        RAISE EXCEPTION 'invalid wallet address' USING ERRCODE = '22023';
    END IF;
    IF v_nullifier !~ '^0x[0-9a-fA-F]{64}$' THEN
        RAISE EXCEPTION 'invalid nullifier hash' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO v_row FROM public.alpha_tester_approvals a WHERE a.user_id = v_uid FOR UPDATE;
    IF NOT FOUND OR v_row.status <> 'approved' THEN
        RAISE EXCEPTION 'not an approved alpha tester' USING ERRCODE = '42501';
    END IF;
    IF v_row.attested_at IS NOT NULL THEN
        RAISE EXCEPTION 'attestation already issued' USING ERRCODE = '23505';
    END IF;
    IF EXISTS (
        SELECT 1 FROM public.alpha_tester_approvals other
         WHERE other.user_id <> v_uid
           AND other.status = 'approved'
           AND lower(other.wallet_address) = lower(v_wallet)
    ) THEN
        RAISE EXCEPTION 'wallet address already bound to another approved tester' USING ERRCODE = '23505';
    END IF;

    UPDATE public.alpha_tester_approvals a
       SET wallet_address = v_wallet,
           nullifier_hash = v_nullifier,
           attested_at = now(),
           updated_at = now()
     WHERE a.user_id = v_uid
     RETURNING * INTO v_row;

    RETURN to_jsonb(v_row);
END $$;

-- Records the on-chain HumanPass mint transaction hash for the caller's attested row.
CREATE OR REPLACE FUNCTION public.record_alpha_tester_mint_tx(p_tx_hash text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
    v_uid uuid := (SELECT auth.uid());
    v_tx text := lower(btrim(coalesce(p_tx_hash, '')));
    v_row public.alpha_tester_approvals;
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'sign in required' USING ERRCODE = '28000';
    END IF;
    IF v_tx !~ '^0x[0-9a-fA-F]{64}$' THEN
        RAISE EXCEPTION 'invalid transaction hash' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO v_row FROM public.alpha_tester_approvals a WHERE a.user_id = v_uid FOR UPDATE;
    IF NOT FOUND OR v_row.status <> 'approved' OR v_row.attested_at IS NULL THEN
        RAISE EXCEPTION 'no attested approval found' USING ERRCODE = '42501';
    END IF;
    IF v_row.pass_tx_hash IS NOT NULL THEN
        RETURN to_jsonb(v_row);
    END IF;

    UPDATE public.alpha_tester_approvals a
       SET pass_tx_hash = v_tx,
           updated_at = now()
     WHERE a.user_id = v_uid
     RETURNING * INTO v_row;

    RETURN to_jsonb(v_row);
END $$;

REVOKE ALL ON FUNCTION public.request_alpha_tester_access(text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.list_alpha_testers() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.set_alpha_tester_status(uuid, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.claim_alpha_tester_attestation(text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.record_alpha_tester_mint_tx(text) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.request_alpha_tester_access(text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_alpha_testers() TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_alpha_tester_status(uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.claim_alpha_tester_attestation(text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.record_alpha_tester_mint_tx(text) TO authenticated;
