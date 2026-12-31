-- Editorial state guards: reviewed or published rows cannot be overwritten in place.
--
-- Before this, logging a dossier or saving a draft with an existing key silently
-- replaced the row whatever its status, so a published article could be changed
-- without passing the human gate again.
--
-- Each function keeps its signature, so existing grants still apply.
-- Rejected writes raise 55000 (wrong state), which the API returns as 409.
-- Rollback: re-run these three functions from 20261226000000.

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
    WHERE news_research_dossiers.status = 'pending_review'
    RETURNING id INTO v_id;

    IF v_id IS NULL THEN
        RAISE EXCEPTION 'dossier is no longer pending review' USING ERRCODE = '55000';
    END IF;

    RETURN v_id;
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
    WHERE news_editorial_articles.status = 'draft'
    RETURNING id INTO v_id;

    IF v_id IS NULL THEN
        RAISE EXCEPTION 'article is no longer a draft' USING ERRCODE = '55000';
    END IF;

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
     WHERE id = p_article_id AND status = 'draft'
     RETURNING dossier_id, slug INTO v_dossier, v_slug;

    IF NOT FOUND THEN
        IF EXISTS (SELECT 1 FROM public.news_editorial_articles a WHERE a.id = p_article_id) THEN
            RAISE EXCEPTION 'article is no longer a draft' USING ERRCODE = '55000';
        END IF;
        RAISE EXCEPTION 'article not found' USING ERRCODE = 'P0002';
    END IF;

    IF v_dossier IS NOT NULL THEN
        UPDATE public.news_research_dossiers
           SET status = 'approved', reviewed_by = v_uid, reviewed_at = now(), updated_at = now()
         WHERE id = v_dossier;
    END IF;

    RETURN jsonb_build_object('id', p_article_id, 'slug', v_slug, 'status', 'published');
END $$;
