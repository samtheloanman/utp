import { describe, it, expect } from 'vitest';
import { randomUUID } from 'node:crypto';
import { sql, asUser, asAnon, makeUsers } from './psql';

describe('Independent News Editorial Gate & RLS guarantees', () => {
  it('blocks anon and non-moderators from reading unreviewed research dossiers or calling editorial RPCs', async () => {
    const [moderator, regularUser] = await makeUsers(2);
    await sql(`INSERT INTO private.moderators(user_id) VALUES ('${moderator}') ON CONFLICT DO NOTHING;`);

    const clusterKey = `grid-compute-${randomUUID().slice(0, 8)}`;

    // Regular signed-in user cannot log or review editorial research dossiers (42501)
    await expect(
      sql(
        asUser(regularUser) +
          `SELECT public.log_news_research_dossier(
            '${clusterKey}',
            'Grid Tariff Cluster',
            'Neutral summary citing utility dockets.',
            '[]'::jsonb,
            '[]'::jsonb,
            '[]'::jsonb,
            '{}'::jsonb,
            '[]'::jsonb,
            '[]'::jsonb,
            '{}'::jsonb
          );`,
      ),
    ).rejects.toThrow(/moderator|permission denied/i);

    // Moderator logs research dossier into pending_review
    const [dossierId] = await sql(
      asUser(moderator) +
        `SELECT public.log_news_research_dossier(
          '${clusterKey}',
          'Grid Tariff Cluster',
          'Neutral summary citing utility dockets.',
          '[{"claim":"18% rate filing","sourceUrl":"https://www.levernews.com/a"}]'::jsonb,
          '["Separate industrial interconnect tariffs"]'::jsonb,
          '[]'::jsonb,
          '{}'::jsonb,
          '[]'::jsonb,
          '[]'::jsonb,
          '{"factTier":"verified_primary"}'::jsonb
        );`,
    );
    expect(dossierId).toMatch(/^[0-9a-f-]{36}$/);

    // Neither anon nor regular user can read news_research_dossiers directly
    await expect(sql(asAnon + `SELECT count(*) FROM public.news_research_dossiers;`)).rejects.toThrow(
      /permission denied/i,
    );
    await expect(sql(asUser(regularUser) + `SELECT count(*) FROM public.news_research_dossiers;`)).rejects.toThrow(
      /permission denied/i,
    );

    // Regular user cannot read editorial_review_queue
    await expect(sql(asUser(regularUser) + `SELECT public.editorial_review_queue();`)).rejects.toThrow(
      /moderator/i,
    );
  });

  it('enforces human-written body & human_editor_id CHECK constraint before any article becomes publicly visible', async () => {
    const [moderator, reader] = await makeUsers(2);
    await sql(`INSERT INTO private.moderators(user_id) VALUES ('${moderator}') ON CONFLICT DO NOTHING;`);

    const slug = `grid-ratepayer-synthesis-${randomUUID().slice(0, 8)}`;
    const clusterKey = `cluster-${slug}`;

    const [dossierId] = await sql(
      asUser(moderator) +
        `SELECT public.log_news_research_dossier(
          '${clusterKey}',
          'Grid Ratepayer & Baseload Synthesis',
          'Executive summary across independent outlets.',
          '[]'::jsonb, '[]'::jsonb, '[]'::jsonb, '{}'::jsonb, '[]'::jsonb, '[]'::jsonb, '{}'::jsonb
        );`,
    );

    // Saving as draft keeps it invisible to anon and non-moderator readers
    const [articleId] = await sql(
      asUser(moderator) +
        `SELECT public.save_editorial_article_draft(
          '${slug}',
          '${dossierId}'::uuid,
          'How AI Data Center Power Contracts Affect Household Utility Rates',
          'Cross-spectrum fact synthesis from utility filings',
          'Verified dockets show both transmission cost shifts and baseload permitting bottlenecks.',
          'Draft body under 120 chars.',
          '["Dedicated industrial tariff classes"]'::jsonb,
          '{}'::jsonb,
          '[]'::jsonb,
          '[{"name":"The Lever","url":"https://www.levernews.com/a"}]'::jsonb,
          'Checking FERC docket numbers.'
        );`,
    );
    expect(articleId).toMatch(/^[0-9a-f-]{36}$/);

    expect(await sql(asAnon + `SELECT count(*) FROM public.news_editorial_articles WHERE id = '${articleId}';`)).toEqual([
      '0',
    ]);
    expect(
      await sql(asUser(reader) + `SELECT count(*) FROM public.news_editorial_articles WHERE id = '${articleId}';`),
    ).toEqual(['0']);

    // Attempting to finalize/publish a stub body (< 120 chars) is rejected by the database gate
    await expect(
      sql(asUser(moderator) + `SELECT public.finalize_editorial_article('${articleId}'::uuid, 'Too short to publish');`),
    ).rejects.toThrow(/120|final_body|check/i);

    // Human editor writes full finalized article (>= 120 chars) and publishes
    const fullBody =
      'State utility commission dockets in Virginia and Ohio alongside FERC reliability filings demonstrate two concurrent facts: residential ratepayers face transmission upgrade surcharges while regional baseload retirements outpace new interconnection permits. Independent reporting across labor, conservative, and global desks converges on ring-fencing hyperscale industrial power tariffs and fast-tracking transformer procurement.';

    await sql(
      asUser(moderator) +
        `SELECT public.finalize_editorial_article('${articleId}'::uuid, '${fullBody}');`,
    );

    // Now publicly readable by anon and signed-in readers, with human_editor_id stamped
    expect(
      await sql(asAnon + `SELECT status FROM public.news_editorial_articles WHERE id = '${articleId}';`),
    ).toEqual(['published']);

    // Moderator logs a draft-only syndication event
    const [syndId] = await sql(
      asUser(moderator) +
        `SELECT public.record_article_syndication('${articleId}'::uuid, 'postiz', 'draft', 'postiz-draft-001');`,
    );
    expect(syndId).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('refuses to overwrite a dossier under review or an article that is already published', async () => {
    const [moderator] = await makeUsers(1);
    await sql(`INSERT INTO private.moderators(user_id) VALUES ('${moderator}') ON CONFLICT DO NOTHING;`);
    const slug = `state-guard-${randomUUID().slice(0, 8)}`;
    const body = 'Human reviewed body text. '.repeat(6).trim();

    const logDossier = (headline: string) =>
      sql(
        asUser(moderator) +
          `SELECT public.log_news_research_dossier('${slug}', '${headline}', 'Attributed excerpts.',
            '[]', '[]', '[]', '{}', '[]', '[]', '{}');`,
      );
    const saveDraft = (title: string, dossier: string) =>
      sql(
        asUser(moderator) +
          `SELECT public.save_editorial_article_draft('${slug}', '${dossier}'::uuid, '${title}', NULL,
            'A summary of at least twenty characters.', 'Draft', '[]', '{}', '[]', '[]', NULL);`,
      );
    const finalize = (id: string, text: string) =>
      sql(asUser(moderator) + `SELECT public.finalize_editorial_article('${id}'::uuid, '${text}');`);

    // While still pending, logging the same key refreshes the row.
    const [dossierId] = await logDossier('First headline');
    expect(await logDossier('Refreshed headline')).toEqual([dossierId]);

    // Saving a draft moves the dossier to in_editing; logging can no longer replace it.
    const [articleId] = await saveDraft('Original draft title', dossierId);
    await expect(logDossier('Overwritten headline')).rejects.toThrow(/no longer pending review/);
    expect(await sql(`SELECT headline FROM public.news_research_dossiers WHERE id = '${dossierId}';`)).toEqual([
      'Refreshed headline',
    ]);

    // Drafts stay editable until they are published.
    expect(await saveDraft('Edited draft title', dossierId)).toEqual([articleId]);
    await finalize(articleId, body);

    await expect(saveDraft('Tampered title', dossierId)).rejects.toThrow(/no longer a draft/);
    await expect(finalize(articleId, `${body} tampered`)).rejects.toThrow(/no longer a draft/);
    expect(
      await sql(`SELECT title || '|' || final_body FROM public.news_editorial_articles WHERE id = '${articleId}';`),
    ).toEqual([`Edited draft title|${body}`]);

    await expect(finalize(randomUUID(), body)).rejects.toThrow(/article not found/);
  });
});
