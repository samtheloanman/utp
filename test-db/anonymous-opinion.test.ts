import { describe, it, expect } from 'vitest';
import { randomBytes } from 'node:crypto';
import { sql, asAnon, asUser, makeUsers } from './psql';

const DENIED = /permission denied/;
const asService = `SET ROLE service_role;\n`;

describe('anonymous opinion votes (Step D)', () => {
  it('stores zero IP columns and isolates salts + raw voter_hash from anon/authenticated', async () => {
    const ipCols = await sql(`
      SELECT table_name || '.' || column_name
        FROM information_schema.columns
       WHERE table_schema = 'public'
         AND table_name IN ('anonymous_opinion_salts', 'anonymous_opinion_votes')
         AND column_name ~* '(ip|addr|host|client)';
    `);
    expect(ipCols).toEqual([]);

    const [alice] = await makeUsers(1);
    for (const roleSql of [asAnon, asUser(alice)]) {
      await expect(sql(roleSql + `SELECT * FROM public.anonymous_opinion_salts;`)).rejects.toThrow(DENIED);
      await expect(sql(roleSql + `SELECT * FROM public.anonymous_opinion_votes;`)).rejects.toThrow(DENIED);
      await expect(
        sql(roleSql + `SELECT public.destroy_anonymous_ballot_salt('ballot-x');`),
      ).rejects.toThrow(DENIED);
    }
  });

  it('enforces one vote per (ballot_key, voter_hash), returns separate tallies via RPC, and destroys salt on close', async () => {
    const ballotKey = `anon-db-test-${randomBytes(4).toString('hex')}`;
    const saltHex = randomBytes(32).toString('hex');
    const voterHash1 = randomBytes(32).toString('hex');
    const voterHash2 = randomBytes(32).toString('hex');
    const signedInBefore = await sql(`SELECT count(*) FROM public.vote_events;`);

    await sql(
      asService +
        `INSERT INTO public.anonymous_opinion_salts (ballot_key, salt_hex) VALUES ('${ballotKey}', '${saltHex}');` +
        `INSERT INTO public.anonymous_opinion_votes (ballot_key, voter_hash, choice) VALUES
          ('${ballotKey}', '${voterHash1}', 'yes'),
          ('${ballotKey}', '${voterHash2}', 'no');`,
    );

    // Repeat from same voter_hash on same ballot fails with unique violation.
    await expect(
      sql(
        asService +
          `INSERT INTO public.anonymous_opinion_votes (ballot_key, voter_hash, choice)
           VALUES ('${ballotKey}', '${voterHash1}', 'no');`,
      ),
    ).rejects.toThrow(/duplicate key value violates unique constraint/);

    // Aggregate tallies are readable by anon without exposing voter_hash.
    const tallies = await sql(
      asAnon +
        `SELECT choice || ':' || vote_count
           FROM public.anonymous_opinion_tallies(ARRAY['${ballotKey}'])
          ORDER BY choice;`,
    );
    expect(tallies).toEqual(['no:1', 'yes:1']);

    // Signed-in vote_events remains completely untouched.
    const signedInAfter = await sql(`SELECT count(*) FROM public.vote_events;`);
    expect(signedInAfter).toEqual(signedInBefore);

    // Destroying per-ballot salt wipes salt_hex to NULL, records destroyed_at, preserves tallies, and refuses new votes.
    await sql(asService + `SELECT public.destroy_anonymous_ballot_salt('${ballotKey}');`);
    const saltAfter = await sql(
      `SELECT (salt_hex IS NULL)::text || ':' || (destroyed_at IS NOT NULL)::text
         FROM public.anonymous_opinion_salts
        WHERE ballot_key = '${ballotKey}';`,
    );
    expect(saltAfter).toEqual(['true:true']);

    const talliesAfterClose = await sql(
      asAnon +
        `SELECT choice || ':' || vote_count
           FROM public.anonymous_opinion_tallies(ARRAY['${ballotKey}'])
          ORDER BY choice;`,
    );
    expect(talliesAfterClose).toEqual(['no:1', 'yes:1']);

    const voterHash3 = randomBytes(32).toString('hex');
    await expect(
      sql(
        asService +
          `INSERT INTO public.anonymous_opinion_votes (ballot_key, voter_hash, choice)
           VALUES ('${ballotKey}', '${voterHash3}', 'yes');`,
      ),
    ).rejects.toThrow(/anonymous opinion ballot is closed/);
  });
});
