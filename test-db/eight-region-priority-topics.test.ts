import { describe, expect, it } from 'vitest';
import { sql, asAnon, asUser, makeUsers } from './psql';

describe('8-Region 24-Topic Priority Ballots Migration & Cohort Voting', () => {
  it('seeds all 24 regional data_poll civic_proposals and 96 options idempotently and supports cohort voting', async () => {
    const [proposalCount] = await sql(
      asAnon +
        `SELECT count(*) FROM public.civic_proposals
          WHERE kind = 'data_poll'
            AND status = 'active'
            AND id::text LIKE 'c8010000-0000-4000-8000-%';`,
    );
    expect(Number(proposalCount)).toBe(24);

    const [optionCount] = await sql(
      asAnon +
        `SELECT count(*) FROM public.civic_proposal_options
          WHERE proposal_id::text LIKE 'c8010000-0000-4000-8000-%';`,
    );
    expect(Number(optionCount)).toBe(96);

    // Cast real votes from In-Country and Displaced/Diaspora cohorts on a seeded regional topic
    const [voterA, voterB] = await makeUsers(2);
    const ballotId = 'c8010000-0000-4000-8000-000000000001';
    const optionA = 'c8020000-0000-4000-8000-000000000101';
    const optionB = 'c8020000-0000-4000-8000-000000000102';

    await sql(asUser(voterA) + `SELECT public.cast_vote('${ballotId}'::uuid, '${optionA}'::uuid, 'in_country') \\g /dev/null`);
    await sql(
      asUser(voterB) + `SELECT public.cast_vote('${ballotId}'::uuid, '${optionB}'::uuid, 'displaced_diaspora') \\g /dev/null`,
    );

    const cohortRows = await sql(
      asAnon +
        `SELECT cohort || ':' || vote_count
           FROM public.civic_proposal_option_cohorts
          WHERE proposal_id = '${ballotId}'::uuid
            AND vote_count > 0
          ORDER BY cohort;`,
    );
    expect(cohortRows).toEqual(['displaced_diaspora:1', 'in_country:1']);
  });
});
