import { describe, expect, it } from 'vitest';
import { asAnon, asUser, makeUsers, sql } from './psql';

const quiet = '\\g /dev/null\n';

describe('hosted debates & spectrum polls persistence, RLS, and voter deduplication', () => {
  it('blocks direct table access while returning seeded debates and spectrum polls through RPCs', async () => {
    const [alice] = await makeUsers(1);

    for (const table of [
      'hosted_debates',
      'hosted_debate_arguments',
      'hosted_debate_stances',
      'spectrum_polls',
      'spectrum_poll_options',
      'spectrum_poll_votes',
    ]) {
      await expect(sql(asAnon + `SELECT count(*) FROM public.${table};`)).rejects.toThrow(
        /permission denied/,
      );
      await expect(sql(asUser(alice) + `SELECT count(*) FROM public.${table};`)).rejects.toThrow(
        /permission denied/,
      );
    }

    const [debateCount] = await sql(
      asAnon + `SELECT jsonb_array_length(public.list_hosted_debates());`,
    );
    expect(Number(debateCount)).toBeGreaterThanOrEqual(3);

    const [pollCount] = await sql(
      asAnon + `SELECT jsonb_array_length(public.list_spectrum_polls());`,
    );
    expect(Number(pollCount)).toBeGreaterThanOrEqual(4);
  });

  it('hosts cited debates, appends arguments, rejects non-https URLs, and deduplicates/replaces voter stances', async () => {
    const [alice, bob] = await makeUsers(2);

    await expect(
      sql(
        asUser(alice) +
          `SELECT public.create_hosted_debate(
            'Auditability in Municipal AI Contracting',
            'Resolved: Public agencies must require open algorithmic impact audits.',
            'AI Legislation',
            'Oxford 3-Round',
            'Public AI deployments require transparent audit logs.',
            'http://insecure.example.com/not-https',
            'Strict source mandates can limit vendor competition.',
            'https://www.nist.gov/itl/ai-risk-management-framework'
          );`,
      ),
    ).rejects.toThrow(/https:\/\//);

    const [debateId] = await sql(
      asUser(alice) +
        `SELECT public.create_hosted_debate(
          'Auditability in Municipal AI Contracting',
          'Resolved: Public agencies must require open algorithmic impact audits.',
          'AI Legislation',
          'Oxford 3-Round',
          'Public AI deployments require transparent audit logs.',
          'https://www.nist.gov/itl/ai-risk-management-framework',
          'Strict source mandates can limit vendor competition.',
          'https://www.gao.gov/fraud-and-improper-payments',
          'NIST Public Record',
          'center',
          'very-high',
          true,
          'GAO Public Record',
          'center',
          'very-high',
          true
        )->>'id';`,
    );
    expect(debateId).toBeTruthy();

    await sql(
      asUser(bob) +
        `SELECT public.add_hosted_debate_argument(
          '${debateId}',
          'synthesis',
          'City Auditor',
          'Escrowed third-party conformity testing protects IP and citizen appeal rights.',
          'https://www.coe.int/en/web/artificial-intelligence/the-framework-convention-on-artificial-intelligence',
          'coe.int (Primary Public Record)',
          'center',
          'very-high',
          true
        ) ${quiet}`,
    );

    // Alice records post=for, then switches to post=against: total stays 1 (for=0, against=1)
    await sql(
      asUser(alice) +
        `SELECT public.record_hosted_debate_stance('${debateId}', 'post', 'for', 'cookie-ignored-when-authed') ${quiet}`,
    );
    const [afterChange] = await sql(
      asUser(alice) +
        `SELECT (public.record_hosted_debate_stance('${debateId}', 'post', 'against', 'cookie-ignored-when-authed')->'postTally')::text;`,
    );
    expect(JSON.parse(afterChange)).toEqual({ for: 0, against: 1, unsure: 0 });

    // Anonymous voter deduplicates by voter token commitment and never leaks commitment in output
    await sql(
      asAnon +
        `SELECT public.record_hosted_debate_stance('${debateId}', 'post', 'for', 'anon-voter-token-0001') ${quiet}`,
    );
    const [afterAnonRepeat] = await sql(
      asAnon +
        `SELECT (public.record_hosted_debate_stance('${debateId}', 'post', 'for', 'anon-voter-token-0001')->'postTally')::text;`,
    );
    expect(JSON.parse(afterAnonRepeat)).toEqual({ for: 1, against: 1, unsure: 0 });
  });

  it('deduplicates and atomically updates 5-band spectrum poll votes when a voter changes option or band', async () => {
    const [alice] = await makeUsers(1);

    const [beforeOpt1Left] = await sql(
      `SELECT count_left::text FROM public.spectrum_poll_options WHERE id = 'ai-opt-usecase-open';`,
    );
    const [beforeOpt2Center] = await sql(
      `SELECT count_center::text FROM public.spectrum_poll_options WHERE id = 'ai-opt-compute-license';`,
    );

    await sql(
      asUser(alice) +
        `SELECT public.cast_spectrum_poll_vote('poll-ai-legislation-model', 'ai-opt-usecase-open', 'left', 'voter-token-a') ${quiet}`,
    );
    expect(
      await sql(
        `SELECT count_left::text FROM public.spectrum_poll_options WHERE id = 'ai-opt-usecase-open';`,
      ),
    ).toEqual([String(Number(beforeOpt1Left) + 1)]);

    // Alice changes vote to option 2 in band 'center' -> option 1 left decrements back, option 2 center increments by 1
    await sql(
      asUser(alice) +
        `SELECT public.cast_spectrum_poll_vote('poll-ai-legislation-model', 'ai-opt-compute-license', 'center', 'voter-token-a') ${quiet}`,
    );
    expect(
      await sql(
        `SELECT count_left::text FROM public.spectrum_poll_options WHERE id = 'ai-opt-usecase-open';`,
      ),
    ).toEqual([beforeOpt1Left]);
    expect(
      await sql(
        `SELECT count_center::text FROM public.spectrum_poll_options WHERE id = 'ai-opt-compute-license';`,
      ),
    ).toEqual([String(Number(beforeOpt2Center) + 1)]);
  });

  it('enforces hourly debate-creation rate limits under concurrent submissions', async () => {
    const [alice] = await makeUsers(1);
    const results = await Promise.allSettled(
      Array.from({ length: 8 }, (_, i) =>
        sql(
          asUser(alice) +
            `SELECT public.create_hosted_debate(
              'Concurrent Debate Motion Number ${i + 1}',
              'Resolved: Rate limiters must serialize parallel RPC bursts cleanly.',
              'Global Governance',
              'Oxford 3-Round',
              'Advisory locks guarantee accurate hourly counters under concurrency.',
              'https://www.nist.gov/itl/ai-risk-management-framework',
              'Unbounded endpoints allow spam floods without transaction locks.',
              'https://www.gao.gov/fraud-and-improper-payments'
            ) ${quiet}`,
        ),
      ),
    );
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(5);
    expect(results.filter((r) => r.status === 'rejected')).toHaveLength(3);
  });
});
