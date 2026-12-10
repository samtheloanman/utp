import { describe, it, expect } from 'vitest';
import { randomUUID } from 'node:crypto';
import { sql, asUser, asAnon, makeUsers } from './psql';

const quiet = '\\g /dev/null\n';

async function propose(user: string, title = 'Fix the bridge'): Promise<string> {
  const [id] = await sql(
    asUser(user) +
      `INSERT INTO public.civic_proposals (title, source_url, kind, proposer_id)
         VALUES ('${title}', 'https://example.test/${randomUUID()}', 'community_proposal', '${user}') RETURNING id;`,
  );
  return id;
}

async function activeIssue(): Promise<string> {
  const [id] = await sql(
    `INSERT INTO public.civic_proposals (title, kind, status) VALUES ('Open issue ${randomUUID()}', 'community_proposal', 'active') RETURNING id;`,
  );
  return id;
}

async function makeModerator(): Promise<string> {
  const [mod] = await makeUsers(1);
  await sql(`INSERT INTO private.moderators (user_id) VALUES ('${mod}');`);
  return mod;
}

describe('community issues start pending', () => {
  it('holds a submitted issue as a draft that only its author can read until a moderator approves it', async () => {
    const [alice, bob] = await makeUsers(2);
    const mod = await makeModerator();
    const id = await propose(alice);

    expect(await sql(`SELECT status FROM public.civic_proposals WHERE id = '${id}';`)).toEqual(['draft']);
    expect(await sql(asAnon + `SELECT count(*) FROM public.civic_proposals WHERE id = '${id}';`)).toEqual(['0']);
    expect(await sql(asUser(bob) + `SELECT count(*) FROM public.civic_proposals WHERE id = '${id}';`)).toEqual(['0']);
    expect(await sql(asUser(alice) + `SELECT count(*) FROM public.civic_proposals WHERE id = '${id}';`)).toEqual(['1']);

    await expect(sql(asUser(bob) + `SELECT public.moderate_content('proposal', '${id}', true);`)).rejects.toThrow(/moderators only/);
    await sql(asUser(mod) + `SELECT public.moderate_content('proposal', '${id}', true) ${quiet}`);
    expect(await sql(asAnon + `SELECT status FROM public.civic_proposals WHERE id = '${id}';`)).toEqual(['active']);
  });

  it('keeps a rejected issue private', async () => {
    const [alice] = await makeUsers(1);
    const mod = await makeModerator();
    const id = await propose(alice, 'Rejected issue');
    await sql(asUser(mod) + `SELECT public.moderate_content('proposal', '${id}', false) ${quiet}`);
    expect(await sql(`SELECT status FROM public.civic_proposals WHERE id = '${id}';`)).toEqual(['archived']);
    expect(await sql(asAnon + `SELECT count(*) FROM public.civic_proposals WHERE id = '${id}';`)).toEqual(['0']);
    expect(await sql(asAnon + `SELECT count(*) FROM public.civic_proposal_options WHERE proposal_id = '${id}';`)).toEqual(['0']);
    expect(await sql(asUser(alice) + `SELECT count(*) FROM public.civic_proposals WHERE id = '${id}';`)).toEqual(['1']);
  });

  it('holds the issue limit when one person submits in parallel', async () => {
    const [alice] = await makeUsers(1);
    const results = await Promise.allSettled(Array.from({ length: 8 }, (_, i) => propose(alice, `Parallel issue ${i}`)));
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(3);
  });

  it('limits a person to three submitted issues a day', async () => {
    const [alice] = await makeUsers(1);
    for (let i = 0; i < 3; i++) await propose(alice, `Issue number ${i}`);
    await expect(propose(alice, 'Issue number four')).rejects.toThrow(/issue limit reached/);
  });
});

describe('upvotes', () => {
  it('toggles one upvote per person and keeps the count exact', async () => {
    const [alice, bob] = await makeUsers(2);
    const id = await activeIssue();
    const toggle = (u: string) => sql(asUser(u) + `SELECT public.toggle_proposal_upvote('${id}')->>'upvote_count';`);

    expect(await toggle(alice)).toEqual(['1']);
    expect(await toggle(bob)).toEqual(['2']);
    expect(await toggle(alice)).toEqual(['1']);
    expect(await sql(`SELECT upvote_count FROM public.civic_proposals WHERE id = '${id}';`)).toEqual(['1']);
    // Bob sees only his own upvote row.
    expect(await sql(asUser(alice) + `SELECT count(*) FROM public.proposal_upvotes;`)).toEqual(['0']);
  });

  it('refuses anonymous callers, direct writes and pending issues', async () => {
    const [alice] = await makeUsers(1);
    const id = await activeIssue();
    const draft = await propose(alice);
    await expect(sql(asAnon + `SELECT public.toggle_proposal_upvote('${id}');`)).rejects.toThrow(/permission denied/);
    await expect(
      sql(asUser(alice) + `INSERT INTO public.proposal_upvotes (proposal_id, user_id) VALUES ('${id}', '${alice}');`),
    ).rejects.toThrow(/permission denied/);
    await expect(sql(asUser(alice) + `UPDATE public.civic_proposals SET upvote_count = 999 WHERE id = '${id}';`)).rejects.toThrow(/permission denied/);
    await expect(sql(asUser(alice) + `SELECT public.toggle_proposal_upvote('${draft}');`)).rejects.toThrow(/issue not found/);
  });
});

describe('comments and reports', () => {
  it('shows a comment by display name only and keeps the table closed to API roles', async () => {
    const [alice] = await makeUsers(1);
    const id = await activeIssue();
    await sql(asUser(alice) + `SELECT public.add_proposal_comment('${id}', '  A plain comment  ') ${quiet}`);

    const rows = await sql(asAnon + `SELECT body || '|' || author_name || '|' || coalesce(is_mine::text, 'null') FROM public.list_proposal_comments('${id}');`);
    expect(rows).toEqual(['A plain comment|Member|null']);
    await expect(sql(asAnon + `SELECT count(*) FROM public.proposal_comments;`)).rejects.toThrow(/permission denied/);
    await expect(sql(asUser(alice) + `SELECT count(*) FROM public.proposal_comments;`)).rejects.toThrow(/permission denied/);
    await expect(sql(asAnon + `SELECT public.add_proposal_comment('${id}', 'x');`)).rejects.toThrow(/permission denied/);
    await expect(sql(asUser(alice) + `SELECT public.add_proposal_comment('${id}', '   ');`)).rejects.toThrow(/1 to 2000/);
  });

  it('limits a person to three comments a minute', async () => {
    const [alice] = await makeUsers(1);
    const id = await activeIssue();
    for (let i = 0; i < 3; i++) await sql(asUser(alice) + `SELECT public.add_proposal_comment('${id}', 'c${i}') ${quiet}`);
    await expect(sql(asUser(alice) + `SELECT public.add_proposal_comment('${id}', 'c4');`)).rejects.toThrow(/comment limit reached/);
  });

  it('holds the comment limit and the report threshold under parallel requests', async () => {
    const [author, ...reporters] = await makeUsers(4);
    const id = await activeIssue();
    const posts = await Promise.allSettled(
      Array.from({ length: 8 }, (_, i) => sql(asUser(author) + `SELECT public.add_proposal_comment('${id}', 'p${i}') ${quiet}`)),
    );
    expect(posts.filter((r) => r.status === 'fulfilled')).toHaveLength(3);

    const [commentId] = await sql(`SELECT id FROM public.proposal_comments WHERE proposal_id = '${id}' LIMIT 1;`);
    await Promise.all(reporters.map((u) => sql(asUser(u) + `SELECT public.report_content('comment', '${commentId}', '') ${quiet}`)));
    expect(await sql(`SELECT status FROM public.proposal_comments WHERE id = '${commentId}';`)).toEqual(['pending']);
  });

  it('pulls a comment back for review after three different reporters, and a moderator decides', async () => {
    const [author, r1, r2, r3] = await makeUsers(4);
    const mod = await makeModerator();
    const id = await activeIssue();
    const [commentId] = await sql(asUser(author) + `SELECT public.add_proposal_comment('${id}', 'Reported text')->>'id';`);
    const report = (u: string) => sql(asUser(u) + `SELECT public.report_content('comment', '${commentId}', 'spam') ${quiet}`);
    const visibleToPublic = () => sql(asAnon + `SELECT count(*) FROM public.list_proposal_comments('${id}');`);

    await report(r1);
    await report(r1); // the same person twice counts once
    await report(r2);
    expect(await visibleToPublic()).toEqual(['1']);
    await report(r3);
    expect(await visibleToPublic()).toEqual(['0']);
    // The author still sees their own comment, marked pending.
    expect(await sql(asUser(author) + `SELECT status FROM public.list_proposal_comments('${id}');`)).toEqual(['pending']);

    await expect(sql(asUser(r1) + `SELECT public.moderation_queue();`)).rejects.toThrow(/moderators only/);
    const [queued] = await sql(asUser(mod) + `SELECT jsonb_array_length(public.moderation_queue()->'comments') > 0;`);
    expect(queued).toBe('t');
    await sql(asUser(mod) + `SELECT public.moderate_content('comment', '${commentId}', false) ${quiet}`);
    expect(await sql(`SELECT status FROM public.proposal_comments WHERE id = '${commentId}';`)).toEqual(['hidden']);
    expect(await sql(`SELECT count(*) FROM public.content_reports WHERE target_id = '${commentId}';`)).toEqual(['0']);
  });
});
