import { describe, it, expect } from 'vitest';
import { sql, asUser, asAnon, makeUsers } from './psql';

const quiet = '\\g /dev/null\n';

async function makeModerator(): Promise<string> {
  const [mod] = await makeUsers(1);
  await sql(`INSERT INTO private.moderators (user_id) VALUES ('${mod}');`);
  return mod;
}

describe('site feedback', () => {
  it('accepts feedback from signed-out and signed-in people and hides it from everyone but moderators', async () => {
    const [alice] = await makeUsers(1);
    const mod = await makeModerator();

    await sql(asAnon + `SELECT public.submit_feedback('bug', 'Vote button does nothing', '/issue/x', 'test-agent') ${quiet}`);
    const [id] = await sql(asUser(alice) + `SELECT public.submit_feedback('suggestion', 'Add a dark mode')->>'id';`);

    expect(await sql(`SELECT user_id IS NULL FROM public.site_feedback WHERE message = 'Vote button does nothing';`)).toEqual(['t']);
    expect(await sql(`SELECT user_id FROM public.site_feedback WHERE id = '${id}';`)).toEqual([alice]);

    // Nobody reads the table directly.
    await expect(sql(asAnon + `SELECT count(*) FROM public.site_feedback;`)).rejects.toThrow(/permission denied/);
    await expect(sql(asUser(alice) + `SELECT count(*) FROM public.site_feedback;`)).rejects.toThrow(/permission denied/);
    await expect(sql(asUser(alice) + `SELECT public.list_feedback();`)).rejects.toThrow(/moderators only/);
    await expect(sql(asAnon + `SELECT public.list_feedback();`)).rejects.toThrow(/permission denied/);

    const listed = await sql(asUser(mod) + `SELECT count(*) FROM jsonb_array_elements(public.list_feedback()) e WHERE e->>'id' = '${id}';`);
    expect(listed).toEqual(['1']);

    await expect(sql(asUser(alice) + `SELECT public.set_feedback_status('${id}', 'done');`)).rejects.toThrow(/moderators only/);
    await sql(asUser(mod) + `SELECT public.set_feedback_status('${id}', 'done') ${quiet}`);
    expect(await sql(`SELECT status FROM public.site_feedback WHERE id = '${id}';`)).toEqual(['done']);
  });

  it('rejects bad input', async () => {
    const [alice] = await makeUsers(1);
    await expect(sql(asUser(alice) + `SELECT public.submit_feedback('spam', 'hello there');`)).rejects.toThrow(/unknown category/);
    await expect(sql(asUser(alice) + `SELECT public.submit_feedback('bug', '  a ');`)).rejects.toThrow(/3 to 2000/);
  });

  it('limits a signed-in person to ten an hour, even in parallel', async () => {
    const [alice] = await makeUsers(1);
    const results = await Promise.allSettled(
      Array.from({ length: 14 }, (_, i) => sql(asUser(alice) + `SELECT public.submit_feedback('other', 'Note number ${i}') ${quiet}`)),
    );
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(10);
    await expect(sql(asUser(alice) + `SELECT public.submit_feedback('other', 'One more note');`)).rejects.toThrow(/feedback limit reached/);
  });
});
