import { describe, it, expect } from 'vitest';
import { randomUUID } from 'node:crypto';
import { sql, asUser, asAnon, makeUsers } from './psql';

const asService = `SET ROLE service_role;\n`;

function story(over: Record<string, unknown> = {}) {
  return {
    url: `https://example.test/${randomUUID()}`,
    source_id: 'propublica',
    lens: 'center_investigative',
    title: 'A story',
    raw_excerpt: 'The outlet’s own words.',
    topic_slug: null,
    published_at: new Date().toISOString(),
    ...over,
  };
}

async function ingest(rows: object[]): Promise<string> {
  const [n] = await sql(asService + `SELECT public.ingest_stories($j$${JSON.stringify(rows)}$j$::jsonb);`);
  return n;
}

async function storyId(url: string): Promise<string> {
  const [id] = await sql(`SELECT id FROM public.stories WHERE url = '${url}';`);
  return id;
}

async function makeStory(): Promise<string> {
  const row = story();
  await ingest([row]);
  return storyId(row.url);
}

async function makeIssue(title = `Issue ${randomUUID()}`): Promise<string> {
  const [id] = await sql(
    `INSERT INTO public.civic_proposals (title, kind, status) VALUES ('${title}', 'community_proposal', 'active') RETURNING id;`,
  );
  return id;
}

/** Inserts comments directly, past the per-person rate limit. Every third shares a timestamp. */
async function seedComments(column: 'story_id' | 'proposal_id', id: string, author: string, n: number) {
  await sql(`INSERT INTO public.proposal_comments (${column}, author_id, body, created_at)
    SELECT '${id}', '${author}', 'c' || i, now() - interval '1 hour' + (i / 3) * interval '1 microsecond'
      FROM generate_series(1, ${n}) i;`);
}

describe('stories', () => {
  it('stores each URL once and only counts real changes', async () => {
    const row = story();
    expect(await ingest([row, row])).toBe('1');
    expect(await ingest([row])).toBe('0');
    expect(await ingest([{ ...row, title: 'Corrected headline' }])).toBe('1');
    expect(await sql(`SELECT title, updated_at >= created_at FROM public.stories WHERE url = '${row.url}';`)).toEqual([
      'Corrected headline|t',
    ]);
  });

  it('never stores a story as published in the future, or with an unsafe link', async () => {
    const row = story({ published_at: '2099-01-01T00:00:00Z' });
    await ingest([row]);
    expect(await sql(`SELECT published_at <= now() FROM public.stories WHERE url = '${row.url}';`)).toEqual(['t']);
    await expect(ingest([story({ url: 'javascript:alert(1)' })])).rejects.toThrow(/check constraint/);
  });

  it('is readable by everyone and writable only by the ingest job', async () => {
    const [alice] = await makeUsers(1);
    expect(await sql(asAnon + `SELECT count(*) >= 0 FROM public.stories;`)).toEqual(['t']);
    for (const who of [asAnon, asUser(alice)]) {
      await expect(sql(who + `SELECT public.ingest_stories('[]');`)).rejects.toThrow(/permission denied/);
      await expect(sql(who + `DELETE FROM public.stories;`)).rejects.toThrow(/permission denied/);
    }
  });

  it('pages newest first without gaps or repeats when stories share a timestamp', async () => {
    const topic = `t-${randomUUID()}`;
    const at = new Date(Date.now() - 60_000).toISOString();
    await ingest(Array.from({ length: 7 }, () => story({ topic_slug: topic, published_at: at })));
    const seen: string[] = [];
    let after = '';
    for (;;) {
      const page = await sql(
        asAnon + `SELECT id || ',' || published_at FROM public.list_stories(p_topic => '${topic}', p_limit => 3${after});`,
      );
      if (page.length === 0) break;
      seen.push(...page.map((r) => r.split(',')[0]));
      const [id, ts] = page[page.length - 1].split(',');
      after = `, p_before_at => '${ts}', p_before_id => '${id}'`;
    }
    expect(seen).toHaveLength(7);
    expect(new Set(seen).size).toBe(7);
  });

  it('reports the latest story per outlet for an event, and lets only the ingest job set events', async () => {
    const [alice] = await makeUsers(1);
    const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();
    const rows = [
      story({ title: 'older', published_at: hoursAgo(2) }),
      story({ title: 'newer', published_at: hoursAgo(1) }),
      story({ title: 'other outlet', source_id: 'the-lever' }),
      story({ title: 'other event' }),
    ];
    await ingest(rows);
    const ids = await Promise.all(rows.map((r) => storyId(r.url)));
    const assign = `SELECT public.set_story_events('${JSON.stringify(ids.slice(0, 3).map((id) => ({ id, event_id: ids[0] })))}');`;
    for (const who of [asAnon, asUser(alice)]) {
      await expect(sql(who + assign)).rejects.toThrow(/permission denied/);
      await expect(sql(who + `SELECT public.recent_stories(1);`)).rejects.toThrow(/permission denied/);
    }
    expect(await sql(asService + assign)).toEqual(['3']);
    expect(await sql(asService + assign)).toEqual(['0']);
    expect(
      await sql(asAnon + `SELECT x->>'title' FROM jsonb_array_elements(public.event_coverage(ARRAY['${ids[0]}']::uuid[])) x ORDER BY 1;`),
    ).toEqual(['newer', 'other outlet']);
    expect(
      await sql(asService + `SELECT x->>'event_id' FROM jsonb_array_elements(public.recent_stories(1)) x WHERE x->>'id' = '${ids[2]}';`),
    ).toEqual([ids[0]]);
  });
});

describe('comment threads', () => {
  it.each(['story_id', 'proposal_id'] as const)('pages through more than 200 comments by %s', async (column) => {
    const [alice] = await makeUsers(1);
    const id = column === 'story_id' ? await makeStory() : await makeIssue();
    await seedComments(column, id, alice, 250);
    const seen: string[] = [];
    let after = '';
    for (;;) {
      const page = await sql(
        asAnon + `SELECT id || ',' || created_at FROM public.list_comments(p_${column} => '${id}', p_limit => 100${after});`,
      );
      if (page.length === 0) break;
      seen.push(...page.map((r) => r.split(',')[0]));
      const [last, ts] = page[page.length - 1].split(',');
      after = `, p_after_at => '${ts}', p_after_id => '${last}'`;
    }
    expect(seen).toHaveLength(250);
    expect(new Set(seen).size).toBe(250);
  });

  it('allows one level of replies inside the same thread only', async () => {
    const [alice, bob] = await makeUsers(2);
    const [id, other] = [await makeStory(), await makeStory()];
    const add = (who: string, thread: string, parent: string | null) =>
      sql(
        asUser(who) +
          `SELECT public.add_comment('text', p_story_id => '${thread}', p_parent_id => ${parent ? `'${parent}'` : 'NULL'})->>'id';`,
      );
    const [top] = await add(alice, id, null);
    const [reply] = await add(bob, id, top);

    await expect(add(bob, id, reply)).rejects.toThrow(/reply to not found/);
    await expect(add(bob, other, top)).rejects.toThrow(/reply to not found/);
    expect(await sql(asAnon + `SELECT id || '|' || reply_count FROM public.list_comments(p_story_id => '${id}');`)).toEqual([
      `${top}|1`,
    ]);
    const replies = asAnon + `SELECT id FROM public.list_comments(p_story_id => '${id}', p_parent_id => '${top}');`;
    expect(await sql(replies)).toEqual([reply]);

    // Hiding a comment hides its replies too.
    await sql(`UPDATE public.proposal_comments SET status = 'hidden' WHERE id = '${top}';`);
    expect(await sql(replies)).toEqual([]);
    expect(await sql(asAnon + `SELECT comment_count FROM public.list_stories(p_id => '${id}');`)).toEqual(['0']);
  });

  it('hides replies to a hidden comment from the older list function too', async () => {
    const [alice, bob] = await makeUsers(2);
    const id = await makeIssue();
    const [top] = await sql(asUser(alice) + `SELECT public.add_comment('top', '${id}')->>'id';`);
    await sql(asUser(bob) + `SELECT public.add_comment('reply', '${id}', p_parent_id => '${top}');`);
    const list = asAnon + `SELECT body FROM public.list_proposal_comments('${id}');`;
    expect(await sql(list)).toEqual(['top', 'reply']);
    await sql(`UPDATE public.proposal_comments SET status = 'pending' WHERE id = '${top}';`);
    expect(await sql(list)).toEqual([]);
  });

  it('needs exactly one thread, a signed-in caller and shares one rate limit across threads', async () => {
    const [alice] = await makeUsers(1);
    const [s, p] = [await makeStory(), await makeIssue()];
    await expect(sql(asAnon + `SELECT public.add_comment('x', p_story_id => '${s}');`)).rejects.toThrow(/permission denied/);
    await expect(sql(asUser(alice) + `SELECT public.add_comment('x');`)).rejects.toThrow(/one proposal or one story/);
    await expect(sql(asUser(alice) + `SELECT public.add_comment('x', '${p}', '${s}');`)).rejects.toThrow(/one proposal or one story/);
    await expect(
      sql(asUser(alice) + `SELECT public.add_comment('x', p_story_id => '${randomUUID()}');`),
    ).rejects.toThrow(/not found/);
    await sql(asUser(alice) + `SELECT public.add_comment('1', p_story_id => '${s}');`);
    await sql(asUser(alice) + `SELECT public.add_comment('2', p_story_id => '${s}');`);
    await sql(asUser(alice) + `SELECT public.add_proposal_comment('${p}', '3');`);
    await expect(sql(asUser(alice) + `SELECT public.add_comment('4', p_story_id => '${s}');`)).rejects.toThrow(/limit reached/);
  });

  it('sends a reported story comment to moderators with its story', async () => {
    const [author, r1, r2, r3, mod] = await makeUsers(5);
    await sql(`INSERT INTO private.moderators (user_id) VALUES ('${mod}');`);
    const id = await makeStory();
    const [comment] = await sql(asUser(author) + `SELECT public.add_comment('bad', p_story_id => '${id}')->>'id';`);
    for (const u of [r1, r2, r3]) await sql(asUser(u) + `SELECT public.report_content('comment', '${comment}', '');`);
    expect(await sql(asAnon + `SELECT count(*) FROM public.list_comments(p_story_id => '${id}');`)).toEqual(['0']);
    expect(
      await sql(
        asUser(mod) +
          `SELECT c->>'story_id' FROM jsonb_array_elements(public.moderation_queue()->'comments') c WHERE c->>'id' = '${comment}';`,
      ),
    ).toEqual([id]);
  });
});

describe('hot topics', () => {
  it('ranks by votes plus visible comments in the window and leaves out quiet topics', async () => {
    const voters = await makeUsers(3);
    const [busy, chatty, quiet, old] = await Promise.all([makeIssue(), makeIssue(), makeIssue(), makeIssue()]);
    const options = await sql(`SELECT id FROM public.civic_proposal_options WHERE proposal_id = '${busy}' ORDER BY sort_order LIMIT 2;`);
    for (const v of voters) await sql(asUser(v) + `SELECT public.cast_vote('${busy}', '${options[0]}');`);
    // Changing a vote must not count twice.
    await sql(asUser(voters[0]) + `SELECT public.cast_vote('${busy}', '${options[1]}');`);
    await seedComments('proposal_id', chatty, voters[0], 2);
    await sql(`INSERT INTO public.proposal_comments (proposal_id, author_id, body, status) VALUES ('${chatty}', '${voters[1]}', 'x', 'hidden');`);
    await sql(`INSERT INTO public.proposal_comments (proposal_id, author_id, body, created_at)
      SELECT '${old}', '${voters[1]}', 'x', now() - interval '2 days' FROM generate_series(1, 9);`);

    const ids = [busy, chatty, quiet, old].map((i) => `'${i}'`).join(',');
    const hot = (hours: number) =>
      sql(
        asAnon +
          `SELECT id || '|' || vote_count || '|' || comment_count FROM public.hot_topics(${hours}, 20) WHERE id IN (${ids});`,
      );
    expect(await hot(24)).toEqual([`${busy}|3|0`, `${chatty}|0|2`]);
    expect((await hot(168))[0]).toBe(`${old}|0|9`);
  });
});
