-- Stored news stories, story discussion threads, one level of replies and hot topics.
--
--   * Stories are written only by the scheduled ingest (service_role), so page
--     views never trigger feed requests. Excerpts are the outlet's own words.
--   * A comment belongs to exactly one thread: a proposal or a story. A reply
--     may only answer a top-level comment in the same thread.
--   * Comment lists page by (created_at, id). The old list stopped at 200.
--   * Hot topics count real votes and visible comments inside a time window.
--
-- Rollback: restore add_proposal_comment, list_proposal_comments and moderation_queue from
-- 20261207000000, drop the new functions, delete comments with a story_id or
-- parent_id, then drop those columns and the stories table.

-- 1. Stories -------------------------------------------------------------------
CREATE TABLE public.stories (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    url text NOT NULL UNIQUE CHECK (url ~ '^https?://' AND length(url) <= 2000),
    source_id text NOT NULL,
    lens text NOT NULL CHECK (lens IN (
        'left_independent', 'center_investigative', 'right_independent', 'libertarian',
        'cross_partisan_populist', 'heterodox_independent', 'multipolar_global', 'non_aligned')),
    title text NOT NULL CHECK (length(title) BETWEEN 1 AND 500),
    raw_excerpt text NOT NULL DEFAULT '' CHECK (length(raw_excerpt) <= 1000),
    thumbnail_url text CHECK (thumbnail_url ~ '^https?://'),
    topic_slug text,
    -- Shared by stories about the same event; null when no other story matches.
    event_id uuid,
    published_at timestamptz NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_stories_latest ON public.stories (published_at DESC, id DESC);
CREATE INDEX idx_stories_topic ON public.stories (topic_slug, published_at DESC, id DESC) WHERE topic_slug IS NOT NULL;
CREATE INDEX idx_stories_event ON public.stories (event_id, source_id, published_at DESC, id DESC) WHERE event_id IS NOT NULL;
ALTER TABLE public.stories ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.stories FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.stories TO anon, authenticated;
CREATE POLICY "Stories are publicly readable" ON public.stories FOR SELECT USING (true);

-- Adds new stories and refreshes changed ones. Returns how many rows were written.
CREATE FUNCTION public.ingest_stories(p_rows jsonb) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
    v_written integer;
BEGIN
    IF jsonb_typeof(p_rows) IS DISTINCT FROM 'array' OR jsonb_array_length(p_rows) > 1000 THEN
        RAISE EXCEPTION 'expected an array of at most 1000 stories' USING ERRCODE = '22023';
    END IF;
    INSERT INTO public.stories AS s (url, source_id, lens, title, raw_excerpt, thumbnail_url, topic_slug, published_at)
    SELECT DISTINCT ON (r.url) r.url, r.source_id, r.lens, r.title, coalesce(r.raw_excerpt, ''),
           r.thumbnail_url, r.topic_slug, least(r.published_at, now())
      FROM jsonb_to_recordset(p_rows) AS r(
           url text, source_id text, lens text, title text, raw_excerpt text,
           thumbnail_url text, topic_slug text, published_at timestamptz)
     ORDER BY r.url
    ON CONFLICT (url) DO UPDATE
        SET title = EXCLUDED.title,
            raw_excerpt = EXCLUDED.raw_excerpt,
            thumbnail_url = EXCLUDED.thumbnail_url,
            topic_slug = EXCLUDED.topic_slug,
            updated_at = now()
        WHERE (s.title, s.raw_excerpt, s.thumbnail_url, s.topic_slug)
              IS DISTINCT FROM (EXCLUDED.title, EXCLUDED.raw_excerpt, EXCLUDED.thumbnail_url, EXCLUDED.topic_slug);
    GET DIAGNOSTICS v_written = ROW_COUNT;
    RETURN v_written;
END $$;

-- Everything the ingest needs to group recent stories into events, as one value so
-- the API's row limit cannot cut it short.
CREATE FUNCTION public.recent_stories(p_hours integer) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
    SELECT coalesce(jsonb_agg(r), '[]'::jsonb) FROM (
        SELECT s.id, s.title, s.raw_excerpt, s.published_at, s.event_id
          FROM public.stories s
         WHERE s.published_at > now() - make_interval(hours => p_hours)
         ORDER BY s.published_at DESC, s.id DESC
         LIMIT 3000
    ) r;
$$;

-- Stores which event each story belongs to: [{id, event_id}], null for none.
CREATE FUNCTION public.set_story_events(p_rows jsonb) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
    v_changed integer;
BEGIN
    UPDATE public.stories s SET event_id = r.event_id
      FROM jsonb_to_recordset(p_rows) AS r(id uuid, event_id uuid)
     WHERE s.id = r.id AND s.event_id IS DISTINCT FROM r.event_id;
    GET DIAGNOSTICS v_changed = ROW_COUNT;
    RETURN v_changed;
END $$;

-- The latest story per outlet for each event.
CREATE FUNCTION public.event_coverage(p_event_ids uuid[]) RETURNS jsonb
LANGUAGE sql STABLE SET search_path = pg_catalog, public AS $$
    SELECT coalesce(jsonb_agg(c), '[]'::jsonb) FROM (
        SELECT DISTINCT ON (s.event_id, s.source_id)
               s.event_id, s.source_id, s.url, s.title, s.raw_excerpt
          FROM public.stories s
         WHERE s.event_id = ANY (p_event_ids[1:50])
         ORDER BY s.event_id, s.source_id, s.published_at DESC, s.id DESC
    ) c;
$$;

-- 2. Threads and replies ---------------------------------------------------------
ALTER TABLE public.proposal_comments
    ALTER COLUMN proposal_id DROP NOT NULL,
    ADD COLUMN story_id uuid REFERENCES public.stories(id) ON DELETE CASCADE,
    ADD COLUMN parent_id uuid REFERENCES public.proposal_comments(id) ON DELETE CASCADE,
    ADD CONSTRAINT proposal_comments_one_thread CHECK (num_nonnulls(proposal_id, story_id) = 1);
CREATE INDEX idx_proposal_comments_page ON public.proposal_comments (proposal_id, created_at, id) WHERE parent_id IS NULL;
CREATE INDEX idx_story_comments_page ON public.proposal_comments (story_id, created_at, id);
CREATE INDEX idx_comment_replies_page ON public.proposal_comments (parent_id, created_at, id);
CREATE INDEX IF NOT EXISTS idx_vote_events_created_ballot_voter ON public.vote_events (created_at DESC, ballot_id, voter_commitment);
CREATE INDEX IF NOT EXISTS idx_proposal_comments_visible_created_proposal ON public.proposal_comments (created_at DESC, proposal_id, parent_id) WHERE status = 'visible' AND proposal_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_story_comments_visible ON public.proposal_comments (story_id, parent_id) WHERE status = 'visible';
CREATE INDEX IF NOT EXISTS idx_comment_replies_visible ON public.proposal_comments (parent_id) WHERE status = 'visible';

-- A reply is public only while the comment it answers is.
CREATE FUNCTION private.parent_is_visible(p_parent_id uuid) RETURNS boolean
LANGUAGE sql STABLE SET search_path = pg_catalog, public AS $$
    SELECT p_parent_id IS NULL
        OR EXISTS (SELECT 1 FROM public.proposal_comments c WHERE c.id = p_parent_id AND c.status = 'visible');
$$;
REVOKE ALL ON FUNCTION private.parent_is_visible(uuid) FROM PUBLIC;

CREATE FUNCTION public.add_comment(
    p_body text, p_proposal_id uuid DEFAULT NULL, p_story_id uuid DEFAULT NULL, p_parent_id uuid DEFAULT NULL
) RETURNS jsonb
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
    IF num_nonnulls(p_proposal_id, p_story_id) <> 1 THEN
        RAISE EXCEPTION 'name one proposal or one story' USING ERRCODE = '22023';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.civic_proposals p WHERE p.id = p_proposal_id AND p.status = 'active')
       AND NOT EXISTS (SELECT 1 FROM public.stories s WHERE s.id = p_story_id) THEN
        RAISE EXCEPTION 'issue not found' USING ERRCODE = 'P0002';
    END IF;
    IF p_parent_id IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM public.proposal_comments c
         WHERE c.id = p_parent_id AND c.parent_id IS NULL AND c.status = 'visible'
           AND (c.proposal_id = p_proposal_id OR c.story_id = p_story_id)
    ) THEN
        RAISE EXCEPTION 'comment to reply to not found' USING ERRCODE = 'P0002';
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

    INSERT INTO public.proposal_comments (proposal_id, story_id, parent_id, author_id, body)
    VALUES (p_proposal_id, p_story_id, p_parent_id, v_uid, v_body)
    RETURNING * INTO v_row;

    RETURN jsonb_build_object('id', v_row.id, 'parent_id', v_row.parent_id, 'body', v_row.body, 'created_at', v_row.created_at);
END $$;

-- Kept for callers deployed before this migration.
CREATE OR REPLACE FUNCTION public.add_proposal_comment(p_proposal_id uuid, p_body text) RETURNS jsonb
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
    SELECT public.add_comment(p_body, p_proposal_id);
$$;

-- Also kept for them; now without replies to a hidden comment.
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
       AND private.parent_is_visible(c.parent_id)
     ORDER BY c.created_at
     LIMIT 200;
$$;

-- One page of a thread, oldest first. Without p_parent_id: top-level comments.
-- With it: that comment's replies. Pass the last row's created_at and id to continue.
CREATE FUNCTION public.list_comments(
    p_proposal_id uuid DEFAULT NULL, p_story_id uuid DEFAULT NULL, p_parent_id uuid DEFAULT NULL,
    p_after_at timestamptz DEFAULT NULL, p_after_id uuid DEFAULT NULL, p_limit integer DEFAULT 50
) RETURNS TABLE (
    id uuid, parent_id uuid, body text, created_at timestamptz, author_name text,
    is_mine boolean, status text, reply_count bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
    SELECT c.id, c.parent_id, c.body, c.created_at,
           coalesce(nullif(btrim(up.username), ''), 'Member'),
           c.author_id = (SELECT auth.uid()),
           c.status,
           (SELECT count(*) FROM public.proposal_comments r WHERE r.parent_id = c.id AND r.status = 'visible')
      FROM public.proposal_comments c
      LEFT JOIN public.user_profiles up ON up.id = c.author_id
     WHERE (c.proposal_id = p_proposal_id OR c.story_id = p_story_id)
       AND c.parent_id IS NOT DISTINCT FROM p_parent_id
       AND (c.status = 'visible' OR c.author_id = (SELECT auth.uid()))
       AND (c.proposal_id IS NULL OR EXISTS (
            SELECT 1 FROM public.civic_proposals p
             WHERE p.id = c.proposal_id AND p.status IN ('active', 'closed', 'promoted_to_dao')))
       AND private.parent_is_visible(p_parent_id)
       AND (p_after_at IS NULL OR (c.created_at, c.id) > (p_after_at, p_after_id))
     ORDER BY c.created_at, c.id
     LIMIT least(greatest(p_limit, 1), 201);
$$;

-- One page of stories, newest first, or a single story by id.
CREATE FUNCTION public.list_stories(
    p_topic text DEFAULT NULL, p_before_at timestamptz DEFAULT NULL, p_before_id uuid DEFAULT NULL,
    p_limit integer DEFAULT 20, p_id uuid DEFAULT NULL
) RETURNS TABLE (
    id uuid, url text, source_id text, lens text, title text, raw_excerpt text, thumbnail_url text,
    topic_slug text, event_id uuid, published_at timestamptz, updated_at timestamptz, comment_count bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
    SELECT s.id, s.url, s.source_id, s.lens, s.title, s.raw_excerpt, s.thumbnail_url,
           s.topic_slug, s.event_id, s.published_at, s.updated_at,
           (SELECT count(*) FROM public.proposal_comments c 
             WHERE c.story_id = s.id AND c.status = 'visible' AND private.parent_is_visible(c.parent_id))
      FROM public.stories s
     WHERE (p_id IS NULL OR s.id = p_id)
       AND (p_topic IS NULL OR s.topic_slug = p_topic)
       AND (p_before_at IS NULL OR (s.published_at, s.id) < (p_before_at, p_before_id))
     ORDER BY s.published_at DESC, s.id DESC
     LIMIT least(greatest(p_limit, 1), 51);
$$;

-- 3. Hot topics ------------------------------------------------------------------
-- Voters are counted once per ballot, so changing a vote does not add heat.
CREATE FUNCTION public.hot_topics(p_hours integer DEFAULT 24, p_limit integer DEFAULT 5)
RETURNS TABLE (id uuid, title text, category text, vote_count bigint, comment_count bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
    WITH since AS (
        SELECT now() - make_interval(hours => least(greatest(p_hours, 1), 168)) AS at
    ), votes AS (
        SELECT e.ballot_id AS id, count(DISTINCT e.voter_commitment) AS n
          FROM public.vote_events e, since WHERE e.created_at > since.at GROUP BY e.ballot_id
    ), talk AS (
        SELECT c.proposal_id AS id, count(*) AS n
          FROM public.proposal_comments c, since
         WHERE c.created_at > since.at AND c.status = 'visible' AND c.proposal_id IS NOT NULL
           AND private.parent_is_visible(c.parent_id)
         GROUP BY c.proposal_id
    )
    SELECT p.id, p.title, p.category, coalesce(v.n, 0), coalesce(t.n, 0)
      FROM public.civic_proposals p
      LEFT JOIN votes v ON v.id = p.id
      LEFT JOIN talk t ON t.id = p.id
     WHERE p.status = 'active' AND coalesce(v.n, 0) + coalesce(t.n, 0) > 0
     ORDER BY coalesce(v.n, 0) + coalesce(t.n, 0) DESC, p.created_at DESC, p.id
     LIMIT least(greatest(p_limit, 1), 20);
$$;

-- 4. The moderation queue also names the story a comment belongs to ----------------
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
                SELECT c.id, c.proposal_id, c.story_id, c.body, c.created_at, c.status,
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

-- 5. Who may call what -------------------------------------------------------------
REVOKE ALL ON FUNCTION public.ingest_stories(jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.recent_stories(integer) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.set_story_events(jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.event_coverage(uuid[]) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.add_comment(text, uuid, uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.list_comments(uuid, uuid, uuid, timestamptz, uuid, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.list_stories(text, timestamptz, uuid, integer, uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.hot_topics(integer, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.ingest_stories(jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.recent_stories(integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.set_story_events(jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION public.event_coverage(uuid[]) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.add_comment(text, uuid, uuid, uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.list_comments(uuid, uuid, uuid, timestamptz, uuid, integer) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.list_stories(text, timestamptz, uuid, integer, uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.hot_topics(integer, integer) TO anon, authenticated;
