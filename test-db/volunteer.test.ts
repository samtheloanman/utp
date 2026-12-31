import { describe, it, expect } from 'vitest';
import { randomUUID } from 'node:crypto';
import { sql, asUser, asAnon, makeUsers } from './psql';

const insert = (email: string) =>
  `INSERT INTO public.volunteer_signups (email, track) VALUES ('${email}', 'Local Events');`;

describe('volunteer signups', () => {
  it('are stored only by the API, once per person and track', async () => {
    const [alice] = await makeUsers(1);
    const email = `${randomUUID()}@example.org`;
    for (const who of [asAnon, asUser(alice)]) {
      await expect(sql(who + insert(email))).rejects.toThrow(/permission denied/);
    }
    await sql(`SET ROLE service_role;\n` + insert(email));
    await expect(sql(`SET ROLE service_role;\n` + insert(email.toUpperCase()))).rejects.toThrow(/volunteer_signups_once/);
  });

  it('are visible to moderators only', async () => {
    const [alice, mod] = await makeUsers(2);
    await sql(`INSERT INTO private.moderators (user_id) VALUES ('${mod}');`);
    const email = `${randomUUID()}@example.org`;
    await sql(insert(email));
    const read = `SELECT count(*) FROM public.volunteer_signups WHERE email = '${email}';`;
    await expect(sql(asAnon + read)).rejects.toThrow(/permission denied/);
    expect(await sql(asUser(alice) + read)).toEqual(['0']);
    expect(await sql(asUser(mod) + read)).toEqual(['1']);
  });
});
