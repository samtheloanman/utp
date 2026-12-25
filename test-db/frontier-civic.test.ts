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

  it('seeds key-issue priority ballots (kind = data_poll) and records hash-chained cast_vote tallies across cohorts', async () => {
    const [alice, bob] = await makeUsers(2);

    const seededBallotIds = [
      'a1000000-0000-4000-8000-000000000001',
      'b2000000-0000-4000-8000-000000000002',
      'c3000000-0000-4000-8000-000000000003',
      'd4000000-0000-4000-8000-000000000004',
    ];

    const [visibleCount] = await sql(
      asAnon +
        `SELECT count(*)::text FROM public.civic_proposals
          WHERE kind = 'data_poll' AND status = 'active'
            AND id IN (${seededBallotIds.map((id) => `'${id}'`).join(', ')});`,
    );
    expect(visibleCount).toBe('4');

    for (const ballotId of seededBallotIds) {
      const [auditPair] = await sql(
        `SELECT public.verify_ballot_chain('${ballotId}')::text || '/' || public.verify_tallies('${ballotId}')::text;`,
      );
      expect(auditPair).toBe('true/true');
    }

    // Cast & supersede votes on the Bitcoin L2 & Post-Quantum Encryption priority ballot
    const btcBallot = 'b2000000-0000-4000-8000-000000000002';
    const optHybridL2 = 'b2000000-0000-4000-8000-000000000201';
    const optStarkStratum = 'b2000000-0000-4000-8000-000000000202';

    const [aliceCastRaw] = await sql(
      asUser(alice) +
        `SELECT public.cast_vote('${btcBallot}', '${optHybridL2}', 'global')::text;`,
    );
    expect(JSON.parse(aliceCastRaw)).toMatchObject({
      event_kind: 'cast',
      changed: true,
      cohort: 'global',
    });

    await sql(
      asUser(bob) +
        `SELECT public.cast_vote('${btcBallot}', '${optHybridL2}', 'in_country') ${quiet}`,
    );

    // Alice supersedes her vote to option 2 under displaced_diaspora cohort
    const [aliceSupersedeRaw] = await sql(
      asUser(alice) +
        `SELECT public.cast_vote('${btcBallot}', '${optStarkStratum}', 'displaced_diaspora')::text;`,
    );
    expect(JSON.parse(aliceSupersedeRaw)).toMatchObject({
      event_kind: 'supersede',
      changed: true,
      cohort: 'displaced_diaspora',
    });

    expect(
      await sql(
        asAnon +
          `SELECT option_key || '=' || vote_count
             FROM public.civic_proposal_options
            WHERE proposal_id = '${btcBallot}'
            ORDER BY sort_order;`,
      ),
    ).toEqual([
      'hybrid_zk_anchor=1',
      'stark_stratum=1',
      'hash_vault_fork=0',
      'ossify_consensus=0',
    ]);

    expect(
      await sql(
        asAnon +
          `SELECT o.option_key || '/' || c.cohort || '=' || c.vote_count
             FROM public.civic_proposal_option_cohorts c
             JOIN public.civic_proposal_options o ON o.id = c.option_id
            WHERE c.proposal_id = '${btcBallot}' AND c.vote_count > 0
            ORDER BY o.sort_order, c.cohort;`,
      ),
    ).toEqual([
      'hybrid_zk_anchor/in_country=1',
      'stark_stratum/displaced_diaspora=1',
    ]);

    const [verifiedAfterVotes] = await sql(
      `SELECT public.verify_ballot_chain('${btcBallot}')::text || '/' || public.verify_tallies('${btcBallot}')::text;`,
    );
    expect(verifiedAfterVotes).toBe('true/true');

    // Re-running the title-aware seed guard must not create duplicate data_poll rows even under a different UUID
    await sql(`
      INSERT INTO public.civic_proposals (id, kind, title, category, status, opens_at)
      SELECT v.id, 'data_poll', v.title, 'Technology', 'active', '2026-01-01T00:00:00.000Z'::timestamptz
      FROM (
        VALUES (
          'f9999999-0000-4000-8000-000000000999'::uuid,
          'How should Bitcoin execute its Layer-2 Post-Quantum Encryption (PQE) transition and verify transactions under hash-power constraints?'
        )
      ) AS v(id, title)
      WHERE NOT EXISTS (
        SELECT 1 FROM public.civic_proposals p
         WHERE p.kind = 'data_poll' AND (p.id = v.id OR lower(btrim(p.title)) = lower(btrim(v.title)))
      )
      ON CONFLICT (id) DO NOTHING ${quiet}
    `);
    const [btcTitleCopies] = await sql(
      asAnon +
        `SELECT count(*)::text FROM public.civic_proposals
          WHERE kind = 'data_poll'
            AND title LIKE 'How should Bitcoin execute its Layer-2 Post-Quantum Encryption%';`,
    );
    expect(btcTitleCopies).toBe('1');
  });
});
