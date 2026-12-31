-- Independent News Intelligence, Fact-First Decision Audit & Human Editorial Gate (UTP-2)
-- Additive schema only. Every table enables RLS and revokes direct API writes.
-- Public readers only ever see human-approved, human-finalized articles (status = 'published').

CREATE SCHEMA IF NOT EXISTS private;

-- 1. Source Reliability & Charter Audits (public provenance catalog) ----------
CREATE TABLE IF NOT EXISTS public.news_source_audits (
    source_slug        text PRIMARY KEY CHECK (source_slug ~ '^[a-z0-9][a-z0-9-]*$'),
    name               text NOT NULL,
    format             text NOT NULL CHECK (format IN ('rss', 'atom', 'rdf', 'youtube')),
    funding_model      text NOT NULL CHECK (funding_model IN (
        'nonprofit_independent',
        'subscriber_independent',
        'creator_independent',
        'independent_media',
        'public_state_funded'
    )),
    editorial_lens     text NOT NULL CHECK (editorial_lens IN (
        'left_independent',
        'center_investigative',
        'right_independent',
        'libertarian',
        'cross_partisan_populist',
        'heterodox_independent',
        'multipolar_global',
        'non_aligned'
    )),
    charter_citation   text NOT NULL,
    fact_score         integer NOT NULL CHECK (fact_score BETWEEN 0 AND 100),
    fact_tier          text NOT NULL CHECK (fact_tier IN (
        'verified_primary',
        'fact_grounded',
        'mixed_verify',
        'unverified_abstain'
    )),
    kelly_ev           numeric(5,4) NOT NULL DEFAULT 0,
    decision_transport text NOT NULL DEFAULT 'rules+mcda',
    last_http_status   integer,
    audited_at         timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.news_source_audits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.news_source_audits FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.news_source_audits TO anon, authenticated;

DROP POLICY IF EXISTS "Source audits are publicly readable" ON public.news_source_audits;
CREATE POLICY "Source audits are publicly readable" ON public.news_source_audits
    FOR SELECT USING (true);

-- 2. Research Dossiers (moderator-only human gate queue) ----------------------
CREATE TABLE IF NOT EXISTS public.news_research_dossiers (
    id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    cluster_key           text UNIQUE NOT NULL CHECK (char_length(btrim(cluster_key)) BETWEEN 3 AND 160),
    headline              text NOT NULL CHECK (char_length(btrim(headline)) BETWEEN 5 AND 300),
    executive_summary     text NOT NULL,
    key_points            jsonb NOT NULL DEFAULT '[]'::jsonb,
    takeaways             jsonb NOT NULL DEFAULT '[]'::jsonb,
    pattern_bridges       jsonb NOT NULL DEFAULT '[]'::jsonb,
    opposite_view_matrix  jsonb NOT NULL DEFAULT '{}'::jsonb,
    correlated_solutions  jsonb NOT NULL DEFAULT '[]'::jsonb,
    source_items          jsonb NOT NULL DEFAULT '[]'::jsonb,
    decision_audit        jsonb NOT NULL DEFAULT '{}'::jsonb,
    status                text NOT NULL DEFAULT 'pending_review' CHECK (
        status IN ('pending_review', 'in_editing', 'approved', 'rejected')
    ),
    created_by            uuid REFERENCES auth.users(id) ON DELETE SET NULL,
    reviewed_by           uuid REFERENCES auth.users(id) ON DELETE SET NULL,
    reviewed_at           timestamptz,
    created_at            timestamptz NOT NULL DEFAULT now(),
    updated_at            timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_news_research_dossiers_created_by
    ON public.news_research_dossiers (created_by);
CREATE INDEX IF NOT EXISTS idx_news_research_dossiers_reviewed_by
    ON public.news_research_dossiers (reviewed_by);

ALTER TABLE public.news_research_dossiers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.news_research_dossiers FROM PUBLIC, anon, authenticated;

-- 3. Human-Finalized Editorial Articles ---------------------------------------
CREATE TABLE IF NOT EXISTS public.news_editorial_articles (
    id                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    slug                   text UNIQUE NOT NULL CHECK (slug ~ '^[a-z0-9][a-z0-9-]{2,140}$'),
    dossier_id             uuid REFERENCES public.news_research_dossiers(id) ON DELETE SET NULL,
    title                  text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 8 AND 260),
    subtitle               text,
    final_summary          text NOT NULL CHECK (char_length(btrim(final_summary)) >= 20),
    final_body             text NOT NULL,
    key_takeaways          jsonb NOT NULL DEFAULT '[]'::jsonb,
    opposite_view_summary  jsonb NOT NULL DEFAULT '{}'::jsonb,
    correlated_solutions   jsonb NOT NULL DEFAULT '[]'::jsonb,
    cited_sources          jsonb NOT NULL DEFAULT '[]'::jsonb,
    status                 text NOT NULL DEFAULT 'draft' CHECK (
        status IN ('draft', 'published', 'archived')
    ),
    human_editor_id        uuid REFERENCES auth.users(id) ON DELETE SET NULL,
    editor_notes           text,
    license                text NOT NULL DEFAULT 'CC-BY-4.0',
    approved_at            timestamptz,
    published_at           timestamptz,
    created_at             timestamptz NOT NULL DEFAULT now(),
    updated_at             timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT news_editorial_articles_human_gate_chk CHECK (
        status <> 'published'
        OR (
            human_editor_id IS NOT NULL
            AND approved_at IS NOT NULL
            AND published_at IS NOT NULL
            AND char_length(btrim(final_body)) >= 120
        )
    )
);

CREATE INDEX IF NOT EXISTS idx_news_editorial_articles_published
    ON public.news_editorial_articles (status, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_news_editorial_articles_dossier_id
    ON public.news_editorial_articles (dossier_id);
CREATE INDEX IF NOT EXISTS idx_news_editorial_articles_human_editor_id
    ON public.news_editorial_articles (human_editor_id);

ALTER TABLE public.news_editorial_articles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.news_editorial_articles FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.news_editorial_articles TO anon, authenticated;

DROP POLICY IF EXISTS "Published human-edited articles are publicly readable" ON public.news_editorial_articles;
CREATE POLICY "Published human-edited articles are publicly readable" ON public.news_editorial_articles
    FOR SELECT
    USING (status = 'published');

DROP POLICY IF EXISTS "Moderators can read draft editorial articles" ON public.news_editorial_articles;
CREATE POLICY "Moderators can read draft editorial articles" ON public.news_editorial_articles
    FOR SELECT TO authenticated
    USING ((SELECT public.is_moderator()));

-- 4. Outbound Syndication Audit Log (moderator-only) --------------------------
CREATE TABLE IF NOT EXISTS public.news_syndication_logs (
    id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    article_id         uuid NOT NULL REFERENCES public.news_editorial_articles(id) ON DELETE CASCADE,
    channel            text NOT NULL CHECK (char_length(btrim(channel)) BETWEEN 2 AND 60),
    mode               text NOT NULL CHECK (mode IN ('draft', 'feed_pull', 'packet_export')),
    external_draft_id  text,
    triggered_by       uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
    created_at         timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_news_syndication_logs_article
    ON public.news_syndication_logs (article_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_news_syndication_logs_triggered_by
    ON public.news_syndication_logs (triggered_by);

ALTER TABLE public.news_syndication_logs ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.news_syndication_logs FROM PUBLIC, anon, authenticated;

-- 5. Moderator-gated RPCs -----------------------------------------------------
CREATE OR REPLACE FUNCTION public.log_news_research_dossier(
    p_cluster_key text,
    p_headline text,
    p_executive_summary text,
    p_key_points jsonb,
    p_takeaways jsonb,
    p_pattern_bridges jsonb,
    p_opposite_view_matrix jsonb,
    p_correlated_solutions jsonb,
    p_source_items jsonb,
    p_decision_audit jsonb
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
    v_uid uuid := (SELECT auth.uid());
    v_id uuid;
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'not authenticated' USING ERRCODE = '28000';
    END IF;
    IF NOT public.is_moderator() THEN
        RAISE EXCEPTION 'moderator required' USING ERRCODE = '42501';
    END IF;

    INSERT INTO public.news_research_dossiers (
        cluster_key,
        headline,
        executive_summary,
        key_points,
        takeaways,
        pattern_bridges,
        opposite_view_matrix,
        correlated_solutions,
        source_items,
        decision_audit,
        status,
        created_by,
        updated_at
    ) VALUES (
        btrim(p_cluster_key),
        btrim(p_headline),
        btrim(p_executive_summary),
        coalesce(p_key_points, '[]'::jsonb),
        coalesce(p_takeaways, '[]'::jsonb),
        coalesce(p_pattern_bridges, '[]'::jsonb),
        coalesce(p_opposite_view_matrix, '{}'::jsonb),
        coalesce(p_correlated_solutions, '[]'::jsonb),
        coalesce(p_source_items, '[]'::jsonb),
        coalesce(p_decision_audit, '{}'::jsonb),
        'pending_review',
        v_uid,
        now()
    )
    ON CONFLICT (cluster_key) DO UPDATE SET
        headline = EXCLUDED.headline,
        executive_summary = EXCLUDED.executive_summary,
        key_points = EXCLUDED.key_points,
        takeaways = EXCLUDED.takeaways,
        pattern_bridges = EXCLUDED.pattern_bridges,
        opposite_view_matrix = EXCLUDED.opposite_view_matrix,
        correlated_solutions = EXCLUDED.correlated_solutions,
        source_items = EXCLUDED.source_items,
        decision_audit = EXCLUDED.decision_audit,
        updated_at = now()
    RETURNING id INTO v_id;

    RETURN v_id;
END $$;

CREATE OR REPLACE FUNCTION public.editorial_review_queue() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
    v_uid uuid := (SELECT auth.uid());
    v_dossiers jsonb;
    v_articles jsonb;
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'not authenticated' USING ERRCODE = '28000';
    END IF;
    IF NOT public.is_moderator() THEN
        RAISE EXCEPTION 'moderator required' USING ERRCODE = '42501';
    END IF;

    SELECT coalesce(jsonb_agg(to_jsonb(d) ORDER BY d.updated_at DESC), '[]'::jsonb)
      INTO v_dossiers
      FROM (
          SELECT id, cluster_key, headline, executive_summary, key_points, takeaways,
                 pattern_bridges, opposite_view_matrix, correlated_solutions,
                 source_items, decision_audit, status, created_at, updated_at
            FROM public.news_research_dossiers
           ORDER BY updated_at DESC
           LIMIT 50
      ) d;

    SELECT coalesce(jsonb_agg(to_jsonb(a) ORDER BY a.updated_at DESC), '[]'::jsonb)
      INTO v_articles
      FROM (
          SELECT id, slug, dossier_id, title, subtitle, final_summary, final_body,
                 key_takeaways, opposite_view_summary, correlated_solutions,
                 cited_sources, status, human_editor_id, editor_notes, license,
                 approved_at, published_at, updated_at
            FROM public.news_editorial_articles
           ORDER BY updated_at DESC
           LIMIT 50
      ) a;

    RETURN jsonb_build_object('dossiers', v_dossiers, 'articles', v_articles);
END $$;

CREATE OR REPLACE FUNCTION public.save_editorial_article_draft(
    p_slug text,
    p_dossier_id uuid,
    p_title text,
    p_subtitle text,
    p_final_summary text,
    p_final_body text,
    p_key_takeaways jsonb,
    p_opposite_view_summary jsonb,
    p_correlated_solutions jsonb,
    p_cited_sources jsonb,
    p_editor_notes text
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
    v_uid uuid := (SELECT auth.uid());
    v_id uuid;
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'not authenticated' USING ERRCODE = '28000';
    END IF;
    IF NOT public.is_moderator() THEN
        RAISE EXCEPTION 'moderator required' USING ERRCODE = '42501';
    END IF;

    INSERT INTO public.news_editorial_articles (
        slug,
        dossier_id,
        title,
        subtitle,
        final_summary,
        final_body,
        key_takeaways,
        opposite_view_summary,
        correlated_solutions,
        cited_sources,
        status,
        human_editor_id,
        editor_notes,
        updated_at
    ) VALUES (
        lower(btrim(p_slug)),
        p_dossier_id,
        btrim(p_title),
        nullif(btrim(coalesce(p_subtitle, '')), ''),
        btrim(p_final_summary),
        coalesce(p_final_body, ''),
        coalesce(p_key_takeaways, '[]'::jsonb),
        coalesce(p_opposite_view_summary, '{}'::jsonb),
        coalesce(p_correlated_solutions, '[]'::jsonb),
        coalesce(p_cited_sources, '[]'::jsonb),
        'draft',
        v_uid,
        nullif(btrim(coalesce(p_editor_notes, '')), ''),
        now()
    )
    ON CONFLICT (slug) DO UPDATE SET
        title = EXCLUDED.title,
        subtitle = EXCLUDED.subtitle,
        final_summary = EXCLUDED.final_summary,
        final_body = EXCLUDED.final_body,
        key_takeaways = EXCLUDED.key_takeaways,
        opposite_view_summary = EXCLUDED.opposite_view_summary,
        correlated_solutions = EXCLUDED.correlated_solutions,
        cited_sources = EXCLUDED.cited_sources,
        human_editor_id = v_uid,
        editor_notes = EXCLUDED.editor_notes,
        updated_at = now()
    RETURNING id INTO v_id;

    IF p_dossier_id IS NOT NULL THEN
        UPDATE public.news_research_dossiers
           SET status = 'in_editing', reviewed_by = v_uid, reviewed_at = now(), updated_at = now()
         WHERE id = p_dossier_id AND status = 'pending_review';
    END IF;

    RETURN v_id;
END $$;

CREATE OR REPLACE FUNCTION public.finalize_editorial_article(
    p_article_id uuid,
    p_final_body text
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
    v_uid uuid := (SELECT auth.uid());
    v_trimmed text := btrim(coalesce(p_final_body, ''));
    v_dossier uuid;
    v_slug text;
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'not authenticated' USING ERRCODE = '28000';
    END IF;
    IF NOT public.is_moderator() THEN
        RAISE EXCEPTION 'moderator required' USING ERRCODE = '42501';
    END IF;
    IF char_length(v_trimmed) < 120 THEN
        RAISE EXCEPTION 'human-finalized final_body must be at least 120 characters' USING ERRCODE = '22023';
    END IF;

    UPDATE public.news_editorial_articles
       SET final_body = v_trimmed,
           status = 'published',
           human_editor_id = v_uid,
           approved_at = now(),
           published_at = coalesce(published_at, now()),
           updated_at = now()
     WHERE id = p_article_id
     RETURNING dossier_id, slug INTO v_dossier, v_slug;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'article not found' USING ERRCODE = 'P0002';
    END IF;

    IF v_dossier IS NOT NULL THEN
        UPDATE public.news_research_dossiers
           SET status = 'approved', reviewed_by = v_uid, reviewed_at = now(), updated_at = now()
         WHERE id = v_dossier;
    END IF;

    RETURN jsonb_build_object('id', p_article_id, 'slug', v_slug, 'status', 'published');
END $$;

CREATE OR REPLACE FUNCTION public.record_article_syndication(
    p_article_id uuid,
    p_channel text,
    p_mode text,
    p_external_draft_id text DEFAULT NULL
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
    v_uid uuid := (SELECT auth.uid());
    v_status text;
    v_id uuid;
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'not authenticated' USING ERRCODE = '28000';
    END IF;
    IF NOT public.is_moderator() THEN
        RAISE EXCEPTION 'moderator required' USING ERRCODE = '42501';
    END IF;
    IF p_mode NOT IN ('draft', 'feed_pull', 'packet_export') THEN
        RAISE EXCEPTION 'syndication mode must be draft, feed_pull, or packet_export' USING ERRCODE = '22023';
    END IF;

    SELECT status INTO v_status FROM public.news_editorial_articles WHERE id = p_article_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'article not found' USING ERRCODE = 'P0002';
    END IF;
    IF v_status <> 'published' THEN
        RAISE EXCEPTION 'only human-published articles can be syndicated' USING ERRCODE = '22023';
    END IF;

    INSERT INTO public.news_syndication_logs (article_id, channel, mode, external_draft_id, triggered_by)
    VALUES (p_article_id, btrim(p_channel), p_mode, nullif(btrim(coalesce(p_external_draft_id, '')), ''), v_uid)
    RETURNING id INTO v_id;

    RETURN v_id;
END $$;

REVOKE ALL ON FUNCTION public.log_news_research_dossier(text, text, text, jsonb, jsonb, jsonb, jsonb, jsonb, jsonb, jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.editorial_review_queue() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.save_editorial_article_draft(text, uuid, text, text, text, text, jsonb, jsonb, jsonb, jsonb, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.finalize_editorial_article(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.record_article_syndication(uuid, text, text, text) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.log_news_research_dossier(text, text, text, jsonb, jsonb, jsonb, jsonb, jsonb, jsonb, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.editorial_review_queue() TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_editorial_article_draft(text, uuid, text, text, text, text, jsonb, jsonb, jsonb, jsonb, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.finalize_editorial_article(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.record_article_syndication(uuid, text, text, text) TO authenticated;
