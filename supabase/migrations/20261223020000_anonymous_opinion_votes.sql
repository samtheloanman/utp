-- Anonymous opinion votes (DAO relaunch Step D).
--
-- Completely separate from signed-in votes (vote_events / cast_vote):
--   * Never binding, never rewarded, never mixed into signed-in tallies.
--   * Zero raw IP columns anywhere in the schema.
--   * Each open ballot has a 256-bit random salt in anonymous_opinion_salts
--     (service-role only). Closing the ballot calls destroy_anonymous_ballot_salt()
--     which irreversibly sets salt_hex = NULL and records destroyed_at while
--     leaving aggregate tallies intact.
--   * Raw voter_hash rows are never publicly readable; aggregate counts are
--     served via anonymous_opinion_tallies().

CREATE SCHEMA IF NOT EXISTS private;

-- 1. Per-ballot salts (service-role ONLY). -----------------------------------
CREATE TABLE IF NOT EXISTS public.anonymous_opinion_salts (
    ballot_key text PRIMARY KEY CHECK (char_length(ballot_key) BETWEEN 1 AND 128),
    salt_hex text,
    created_at timestamptz NOT NULL DEFAULT now(),
    destroyed_at timestamptz,
    CONSTRAINT anonymous_opinion_salts_state_check CHECK (
        (destroyed_at IS NULL AND salt_hex IS NOT NULL AND char_length(salt_hex) = 64)
        OR (destroyed_at IS NOT NULL AND salt_hex IS NULL)
    )
);

ALTER TABLE public.anonymous_opinion_salts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.anonymous_opinion_salts FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.anonymous_opinion_salts TO service_role;

-- 2. Anonymous opinion vote rows (service-role write; aggregate read via RPC). -
CREATE TABLE IF NOT EXISTS public.anonymous_opinion_votes (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    ballot_key text NOT NULL REFERENCES public.anonymous_opinion_salts(ballot_key) ON DELETE RESTRICT,
    voter_hash text NOT NULL CHECK (char_length(voter_hash) = 64),
    choice text NOT NULL CHECK (char_length(choice) BETWEEN 1 AND 64),
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (ballot_key, voter_hash)
);

CREATE INDEX IF NOT EXISTS idx_anonymous_opinion_votes_ballot_choice
    ON public.anonymous_opinion_votes (ballot_key, choice);

ALTER TABLE public.anonymous_opinion_votes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.anonymous_opinion_votes FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON public.anonymous_opinion_votes TO service_role;

-- Refuse any insert after the ballot's salt has been destroyed.
CREATE OR REPLACE FUNCTION private.guard_anonymous_opinion_open() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
    v_destroyed timestamptz;
BEGIN
    SELECT destroyed_at INTO v_destroyed
      FROM public.anonymous_opinion_salts
     WHERE ballot_key = NEW.ballot_key;
    IF NOT FOUND OR v_destroyed IS NOT NULL THEN
        RAISE EXCEPTION 'anonymous opinion ballot is closed' USING ERRCODE = 'P0001';
    END IF;
    RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS anonymous_opinion_votes_require_open ON public.anonymous_opinion_votes;
CREATE TRIGGER anonymous_opinion_votes_require_open
    BEFORE INSERT ON public.anonymous_opinion_votes
    FOR EACH ROW EXECUTE FUNCTION private.guard_anonymous_opinion_open();

-- 3. Irreversible per-ballot salt destruction on ballot close. ----------------
CREATE OR REPLACE FUNCTION public.destroy_anonymous_ballot_salt(p_ballot_key text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
    v_key text := btrim(coalesce(p_ballot_key, ''));
    v_destroyed_at timestamptz;
BEGIN
    IF char_length(v_key) < 1 OR char_length(v_key) > 128 THEN
        RAISE EXCEPTION 'invalid ballot_key' USING ERRCODE = '22023';
    END IF;

    INSERT INTO public.anonymous_opinion_salts (ballot_key, salt_hex, destroyed_at)
    VALUES (v_key, NULL, now())
    ON CONFLICT (ballot_key) DO UPDATE
        SET salt_hex = NULL,
            destroyed_at = coalesce(public.anonymous_opinion_salts.destroyed_at, now())
    RETURNING destroyed_at INTO v_destroyed_at;

    RETURN jsonb_build_object(
        'ballot_key', v_key,
        'closed', true,
        'salt_destroyed', true,
        'destroyed_at', v_destroyed_at
    );
END $$;

REVOKE ALL ON FUNCTION public.destroy_anonymous_ballot_salt(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.destroy_anonymous_ballot_salt(text) TO service_role;

-- 4. Public aggregate tally reader (never exposes voter_hash). ----------------
CREATE OR REPLACE FUNCTION public.anonymous_opinion_tallies(p_ballot_keys text[] DEFAULT NULL)
RETURNS TABLE (
    ballot_key text,
    choice text,
    vote_count bigint
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
    SELECT v.ballot_key, v.choice, count(*)::bigint AS vote_count
      FROM public.anonymous_opinion_votes v
     WHERE p_ballot_keys IS NULL OR v.ballot_key = ANY(p_ballot_keys)
     GROUP BY v.ballot_key, v.choice
     ORDER BY v.ballot_key, v.choice;
$$;

REVOKE ALL ON FUNCTION public.anonymous_opinion_tallies(text[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.anonymous_opinion_tallies(text[]) TO anon, authenticated, service_role;
