-- Social layer for issues: upvotes, comments, reports and moderation.
--
-- Rules this migration enforces in the database, not in the API:
--   * A community issue submitted by a signed-in user starts as 'draft' (pending)
--     and is public only after a moderator approves it.
--   * One upvote per person per issue; the count on the issue is kept by the
--     same function that toggles the vote.
--   * Comments are plain text, public at once, and are pulled back to 'pending'
--     when three different people report them.
--   * Submitting issues, commenting and reporting are rate limited per person.
--   * API roles never write these tables directly; every write goes through a
--     SECURITY DEFINER function that reads the caller from auth.uid().
--
-- Error codes raised to the API: 28000 not signed in, 42501 not a moderator,
-- P0002 not found, 54000 rate limit reached, 22023 bad input.

CREATE SCHEMA IF NOT EXISTS private;

-- 1. Moderators --------------------------------------------------------------
CREATE TABLE IF NOT EXISTS private.moderators (
    user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    added_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON private.moderators FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.is_moderator() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
    SELECT EXISTS (SELECT 1 FROM private.moderators m WHERE m.user_id = (SELECT auth.uid()));
$$;

-- 2. New community issues start pending and are rate limited ------------------
CREATE OR REPLACE FUNCTION private.gate_community_proposal() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
    v_uid uuid := (SELECT auth.uid());
BEGIN
    -- Service-side inserts (seeds, ingest jobs) have no end user and are left alone.
    IF v_uid IS NULL THEN
        RETURN NEW;
    END IF;
    -- One limited action at a time per person, so parallel requests cannot all
    -- pass the count below before any of them is committed.
    PERFORM pg_advisory_xact_lock(hashtextextended('utp-social:' || v_uid::text, 0));
    IF (SELECT count(*) FROM public.civic_proposals p
         WHERE p.proposer_id = v_uid AND p.kind = 'community_proposal'
           AND p.created_at > now() - interval '24 hours') >= 3 THEN
        RAISE EXCEPTION 'issue limit reached' USING ERRCODE = '54000';
    END IF;
    NEW.status := 'draft';
    RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS civic_proposals_gate_community ON public.civic_proposals;
CREATE TRIGGER civic_proposals_gate_community
    BEFORE INSERT ON public.civic_proposals
    FOR EACH ROW WHEN (NEW.kind = 'community_proposal')
    EXECUTE FUNCTION private.gate_community_proposal();

-- A rejected or removed community issue is 'archived'. It must not become
-- public that way, so archived community issues are readable by their author only.
DROP POLICY IF EXISTS "Published civic proposals are publicly readable" ON public.civic_proposals;
CREATE POLICY "Published civic proposals are publicly readable" ON public.civic_proposals
    FOR SELECT
    USING (
        (status <> 'draft' AND NOT (kind = 'community_proposal' AND status = 'archived'))
        OR proposer_id = (SELECT auth.uid())
    );

-- 3. Upvotes -----------------------------------------------------------------
ALTER TABLE public.civic_proposals
    ADD COLUMN IF NOT EXISTS upvote_count integer NOT NULL DEFAULT 0 CHECK (upvote_count >= 0);
CREATE INDEX IF NOT EXISTS idx_civic_proposals_top
    ON public.civic_proposals (kind, status, upvote_count DESC, created_at DESC);

CREATE TABLE IF NOT EXISTS public.proposal_upvotes (
    proposal_id uuid NOT NULL REFERENCES public.civic_proposals(id) ON DELETE CASCADE,
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (proposal_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_proposal_upvotes_user ON public.proposal_upvotes (user_id);
ALTER TABLE public.proposal_upvotes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.proposal_upvotes FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.proposal_upvotes TO authenticated;
DROP POLICY IF EXISTS "Users read their own upvotes" ON public.proposal_upvotes;
CREATE POLICY "Users read their own upvotes" ON public.proposal_upvotes
    FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));

CREATE OR REPLACE FUNCTION public.toggle_proposal_upvote(p_proposal_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
    v_uid uuid := (SELECT auth.uid());
    v_upvoted boolean;
    v_count integer;
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'sign in required' USING ERRCODE = '28000';
    END IF;
    -- Lock the issue row so concurrent toggles keep the count exact.
    PERFORM 1 FROM public.civic_proposals p
      WHERE p.id = p_proposal_id AND p.status IN ('active', 'closed', 'promoted_to_dao') FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'issue not found' USING ERRCODE = 'P0002';
    END IF;

    DELETE FROM public.proposal_upvotes u WHERE u.proposal_id = p_proposal_id AND u.user_id = v_uid;
    IF FOUND THEN
        v_upvoted := false;
    ELSE
        INSERT INTO public.proposal_upvotes (proposal_id, user_id) VALUES (p_proposal_id, v_uid);
        v_upvoted := true;
    END IF;

    UPDATE public.civic_proposals p
       SET upvote_count = (SELECT count(*) FROM public.proposal_upvotes u WHERE u.proposal_id = p_proposal_id)
     WHERE p.id = p_proposal_id
     RETURNING p.upvote_count INTO v_count;

    RETURN jsonb_build_object('upvoted', v_upvoted, 'upvote_count', v_count);
END $$;

-- 4. Comments ----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.proposal_comments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    proposal_id uuid NOT NULL REFERENCES public.civic_proposals(id) ON DELETE CASCADE,
    author_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    body text NOT NULL CHECK (length(btrim(body)) BETWEEN 1 AND 2000),
    status text NOT NULL DEFAULT 'visible' CHECK (status IN ('visible', 'pending', 'hidden')),
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_proposal_comments_thread ON public.proposal_comments (proposal_id, created_at);
CREATE INDEX IF NOT EXISTS idx_proposal_comments_author ON public.proposal_comments (author_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_proposal_comments_queue ON public.proposal_comments (created_at) WHERE status = 'pending';
ALTER TABLE public.proposal_comments ENABLE ROW LEVEL SECURITY;
-- No API role reads or writes this table; author ids stay private. Reads go
-- through list_proposal_comments, which returns a display name only.
REVOKE ALL ON public.proposal_comments FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.add_proposal_comment(p_proposal_id uuid, p_body text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
    v_uid uuid := (SELECT auth.uid());
    v_body text := btrim(coalesce(p_body, ''));
    v_row public.proposal_comments;
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'sign in required' USING ERRCODE = '28000';
    END IF;
    IF length(v_body) < 1 OR length(v_body) > 2000 THEN
        RAISE EXCEPTION 'comment must be 1 to 2000 characters' USING ERRCODE = '22023';
    END IF;
    PERFORM 1 FROM public.civic_proposals p WHERE p.id = p_proposal_id AND p.status = 'active';
    IF NOT FOUND THEN
        RAISE EXCEPTION 'issue not found' USING ERRCODE = 'P0002';
    END IF;
    -- One limited action at a time per person, so parallel requests cannot all
    -- pass the count below before any of them is committed.
    PERFORM pg_advisory_xact_lock(hashtextextended('utp-social:' || v_uid::text, 0));
    IF (SELECT count(*) FROM public.proposal_comments c
         WHERE c.author_id = v_uid AND c.created_at > now() - interval '1 minute') >= 3
       OR (SELECT count(*) FROM public.proposal_comments c
         WHERE c.author_id = v_uid AND c.created_at > now() - interval '24 hours') >= 50 THEN
        RAISE EXCEPTION 'comment limit reached' USING ERRCODE = '54000';
    END IF;

    INSERT INTO public.proposal_comments (proposal_id, author_id, body)
    VALUES (p_proposal_id, v_uid, v_body)
    RETURNING * INTO v_row;

    RETURN jsonb_build_object('id', v_row.id, 'body', v_row.body, 'created_at', v_row.created_at);
END $$;

CREATE OR REPLACE FUNCTION public.list_proposal_comments(p_proposal_id uuid)
RETURNS TABLE (id uuid, body text, created_at timestamptz, author_name text, is_mine boolean, status text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
    SELECT c.id, c.body, c.created_at,
           coalesce(nullif(btrim(up.username), ''), 'Member') AS author_name,
           c.author_id = (SELECT auth.uid()) AS is_mine,
           c.status
      FROM public.proposal_comments c
      JOIN public.civic_proposals p ON p.id = c.proposal_id AND p.status IN ('active', 'closed', 'promoted_to_dao')
      LEFT JOIN public.user_profiles up ON up.id = c.author_id
     WHERE c.proposal_id = p_proposal_id
       AND (c.status = 'visible' OR c.author_id = (SELECT auth.uid()))
     ORDER BY c.created_at
     LIMIT 200;
$$;

-- 5. Reports -----------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.content_reports (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    target_type text NOT NULL CHECK (target_type IN ('proposal', 'comment')),
    target_id uuid NOT NULL,
    reporter_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    reason text NOT NULL DEFAULT '' CHECK (length(reason) <= 500),
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (target_type, target_id, reporter_id)
);
CREATE INDEX IF NOT EXISTS idx_content_reports_reporter ON public.content_reports (reporter_id, created_at DESC);
ALTER TABLE public.content_reports ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.content_reports FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.report_content(p_target_type text, p_target_id uuid, p_reason text DEFAULT '')
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
    v_uid uuid := (SELECT auth.uid());
    v_reports integer;
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'sign in required' USING ERRCODE = '28000';
    END IF;
    -- The target row is locked so reports arriving together are counted one
    -- after another and the third one always sees the first two.
    IF p_target_type = 'comment' THEN
        PERFORM 1 FROM public.proposal_comments c WHERE c.id = p_target_id AND c.status = 'visible' FOR UPDATE;
    ELSIF p_target_type = 'proposal' THEN
        PERFORM 1 FROM public.civic_proposals p WHERE p.id = p_target_id AND p.status = 'active' FOR UPDATE;
    ELSE
        RAISE EXCEPTION 'unknown target type' USING ERRCODE = '22023';
    END IF;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'content not found' USING ERRCODE = 'P0002';
    END IF;
    -- One limited action at a time per person, so parallel requests cannot all
    -- pass the count below before any of them is committed.
    PERFORM pg_advisory_xact_lock(hashtextextended('utp-social:' || v_uid::text, 0));
    IF (SELECT count(*) FROM public.content_reports r
         WHERE r.reporter_id = v_uid AND r.created_at > now() - interval '24 hours') >= 20 THEN
        RAISE EXCEPTION 'report limit reached' USING ERRCODE = '54000';
    END IF;

    INSERT INTO public.content_reports (target_type, target_id, reporter_id, reason)
    VALUES (p_target_type, p_target_id, v_uid, left(btrim(coalesce(p_reason, '')), 500))
    ON CONFLICT (target_type, target_id, reporter_id) DO NOTHING;

    SELECT count(*) INTO v_reports FROM public.content_reports r
     WHERE r.target_type = p_target_type AND r.target_id = p_target_id;

    -- Three different reporters pull a comment back for review. Issues are only
    -- queued: hiding a whole issue is a moderator's call.
    IF p_target_type = 'comment' AND v_reports >= 3 THEN
        UPDATE public.proposal_comments c SET status = 'pending' WHERE c.id = p_target_id AND c.status = 'visible';
    END IF;

    RETURN jsonb_build_object('reported', true);
END $$;

-- 6. Moderation --------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.moderation_queue() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
BEGIN
    IF NOT public.is_moderator() THEN
        RAISE EXCEPTION 'moderators only' USING ERRCODE = '42501';
    END IF;
    RETURN jsonb_build_object(
        'proposals', coalesce((
            SELECT jsonb_agg(q ORDER BY q.created_at) FROM (
                SELECT p.id, p.title, p.description, p.source_url, p.category, p.created_at, 'pending'::text AS reason
                  FROM public.civic_proposals p
                 WHERE p.kind = 'community_proposal' AND p.status = 'draft'
                UNION ALL
                SELECT p.id, p.title, p.description, p.source_url, p.category, p.created_at, 'reported'::text
                  FROM public.civic_proposals p
                 WHERE p.kind = 'community_proposal' AND p.status = 'active'
                   AND EXISTS (SELECT 1 FROM public.content_reports r
                                WHERE r.target_type = 'proposal' AND r.target_id = p.id)
                 LIMIT 200
            ) q), '[]'::jsonb),
        'comments', coalesce((
            SELECT jsonb_agg(q ORDER BY q.created_at) FROM (
                SELECT c.id, c.proposal_id, c.body, c.created_at, c.status,
                       (SELECT count(*) FROM public.content_reports r
                         WHERE r.target_type = 'comment' AND r.target_id = c.id) AS reports
                  FROM public.proposal_comments c
                 WHERE c.status = 'pending'
                    OR (c.status = 'visible' AND EXISTS (SELECT 1 FROM public.content_reports r
                                 WHERE r.target_type = 'comment' AND r.target_id = c.id))
                 LIMIT 200
            ) q), '[]'::jsonb)
    );
END $$;

CREATE OR REPLACE FUNCTION public.moderate_content(p_target_type text, p_target_id uuid, p_approve boolean)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
    v_status text;
BEGIN
    IF NOT public.is_moderator() THEN
        RAISE EXCEPTION 'moderators only' USING ERRCODE = '42501';
    END IF;
    IF p_target_type = 'proposal' THEN
        UPDATE public.civic_proposals p
           SET status = CASE WHEN p_approve THEN 'active' ELSE 'archived' END
         WHERE p.id = p_target_id AND p.kind = 'community_proposal' AND p.status IN ('draft', 'active')
         RETURNING p.status INTO v_status;
    ELSIF p_target_type = 'comment' THEN
        UPDATE public.proposal_comments c
           SET status = CASE WHEN p_approve THEN 'visible' ELSE 'hidden' END
         WHERE c.id = p_target_id
         RETURNING c.status INTO v_status;
    ELSE
        RAISE EXCEPTION 'unknown target type' USING ERRCODE = '22023';
    END IF;
    IF v_status IS NULL THEN
        RAISE EXCEPTION 'content not found' USING ERRCODE = 'P0002';
    END IF;
    -- A decision clears the reports so the item leaves the queue.
    DELETE FROM public.content_reports r WHERE r.target_type = p_target_type AND r.target_id = p_target_id;
    RETURN jsonb_build_object('status', v_status);
END $$;

-- 7. Who may call what --------------------------------------------------------
REVOKE ALL ON FUNCTION private.gate_community_proposal() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.is_moderator() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.toggle_proposal_upvote(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.add_proposal_comment(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.report_content(text, uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.moderation_queue() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.moderate_content(text, uuid, boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.list_proposal_comments(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_moderator() TO authenticated;
GRANT EXECUTE ON FUNCTION public.toggle_proposal_upvote(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.add_proposal_comment(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.report_content(text, uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.moderation_queue() TO authenticated;
GRANT EXECUTE ON FUNCTION public.moderate_content(text, uuid, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_proposal_comments(uuid) TO anon, authenticated;
