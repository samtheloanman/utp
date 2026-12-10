-- Site feedback: anyone (signed in or not) can send a bug report, improvement,
-- suggestion, complaint or anything else. Only moderators can read it.
--
-- Pattern matches the social migration: API roles never touch the table;
-- SECURITY DEFINER functions with a pinned search_path do the work and take
-- the caller from auth.uid().

CREATE TABLE IF NOT EXISTS public.site_feedback (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    category text NOT NULL CHECK (category IN ('bug', 'improvement', 'suggestion', 'complaint', 'other')),
    message text NOT NULL CHECK (char_length(message) BETWEEN 3 AND 2000),
    page_url text CHECK (page_url IS NULL OR char_length(page_url) <= 500),
    user_agent text CHECK (user_agent IS NULL OR char_length(user_agent) <= 300),
    user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
    status text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'reviewed', 'done', 'dismissed')),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS site_feedback_status_created_idx ON public.site_feedback (status, created_at DESC);
CREATE INDEX IF NOT EXISTS site_feedback_user_created_idx ON public.site_feedback (user_id, created_at);

ALTER TABLE public.site_feedback ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.site_feedback FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.submit_feedback(
    p_category text,
    p_message text,
    p_page_url text DEFAULT NULL,
    p_user_agent text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
    v_uid uuid := (SELECT auth.uid());
    v_message text := btrim(coalesce(p_message, ''));
    v_id uuid;
BEGIN
    IF p_category IS NULL OR p_category NOT IN ('bug', 'improvement', 'suggestion', 'complaint', 'other') THEN
        RAISE EXCEPTION 'unknown category' USING ERRCODE = '22023';
    END IF;
    IF char_length(v_message) < 3 OR char_length(v_message) > 2000 THEN
        RAISE EXCEPTION 'message must be 3 to 2000 characters' USING ERRCODE = '22023';
    END IF;

    -- Signed-in people: 10 an hour each. Signed-out people share one pool of
    -- 60 an hour for the whole site, so a script cannot flood the inbox.
    -- The lock makes parallel requests count one after another.
    IF v_uid IS NOT NULL THEN
        PERFORM pg_advisory_xact_lock(hashtextextended('utp-feedback:' || v_uid::text, 0));
        IF (SELECT count(*) FROM public.site_feedback f
             WHERE f.user_id = v_uid AND f.created_at > now() - interval '1 hour') >= 10 THEN
            RAISE EXCEPTION 'feedback limit reached' USING ERRCODE = '54000';
        END IF;
    ELSE
        PERFORM pg_advisory_xact_lock(hashtextextended('utp-feedback:anon', 0));
        IF (SELECT count(*) FROM public.site_feedback f
             WHERE f.user_id IS NULL AND f.created_at > now() - interval '1 hour') >= 60 THEN
            RAISE EXCEPTION 'feedback limit reached' USING ERRCODE = '54000';
        END IF;
    END IF;

    INSERT INTO public.site_feedback (category, message, page_url, user_agent, user_id)
    VALUES (p_category, v_message, nullif(left(btrim(coalesce(p_page_url, '')), 500), ''),
            nullif(left(btrim(coalesce(p_user_agent, '')), 300), ''), v_uid)
    RETURNING id INTO v_id;

    RETURN jsonb_build_object('id', v_id);
END;
$$;

CREATE OR REPLACE FUNCTION public.list_feedback(p_status text DEFAULT NULL) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
BEGIN
    IF NOT public.is_moderator() THEN
        RAISE EXCEPTION 'moderators only' USING ERRCODE = '42501';
    END IF;
    RETURN coalesce((
        SELECT jsonb_agg(q ORDER BY q.created_at DESC) FROM (
            SELECT f.id, f.category, f.message, f.page_url, f.status, f.created_at,
                   to_jsonb(u) ->> 'email' AS submitter_email
              FROM public.site_feedback f
              LEFT JOIN auth.users u ON u.id = f.user_id
             WHERE p_status IS NULL OR f.status = p_status
             ORDER BY f.created_at DESC
             LIMIT 200
        ) q), '[]'::jsonb);
END;
$$;

CREATE OR REPLACE FUNCTION public.set_feedback_status(p_id uuid, p_status text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
BEGIN
    IF NOT public.is_moderator() THEN
        RAISE EXCEPTION 'moderators only' USING ERRCODE = '42501';
    END IF;
    IF p_status IS NULL OR p_status NOT IN ('new', 'reviewed', 'done', 'dismissed') THEN
        RAISE EXCEPTION 'unknown status' USING ERRCODE = '22023';
    END IF;
    UPDATE public.site_feedback SET status = p_status WHERE id = p_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'feedback not found' USING ERRCODE = 'P0002';
    END IF;
    RETURN jsonb_build_object('id', p_id, 'status', p_status);
END;
$$;

REVOKE ALL ON FUNCTION public.submit_feedback(text, text, text, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.list_feedback(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.set_feedback_status(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_feedback(text, text, text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.list_feedback(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_feedback_status(uuid, text) TO authenticated;
