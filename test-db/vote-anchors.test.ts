import { describe, it, expect } from 'vitest';
import { sql, asUser, asAnon, makeUsers } from './psql';

const CONTRACT = '0x6aC26Fe5F1e5802203431366E0F9F8e39026e703';
const HEX64_A = `0x${'aa'.repeat(32)}`;
const HEX64_B = `0x${'bb'.repeat(32)}`;
const HEX64_C = `0x${'cc'.repeat(32)}`;
const HEX64_D = `0x${'dd'.repeat(32)}`;
const HEX64_E = `0x${'ee'.repeat(32)}`;

describe('vote_anchors table integrity and RLS', () => {
  it('allows public reads for active proposals, hides draft anchors, and blocks client writes', async () => {
    const [alice, bob] = await makeUsers(2);

    const [activeBallot] = await sql(
      `INSERT INTO public.civic_proposals (kind, title, status)
       VALUES ('community_proposal', 'Public Anchored Ballot', 'active')
       RETURNING id;`,
    );
    const [draftBallot] = await sql(
      `INSERT INTO public.civic_proposals (kind, title, status, proposer_id)
       VALUES ('community_proposal', 'Draft Anchored Ballot', 'draft', '${alice}')
       RETURNING id;`,
    );

    // Service / superuser inserts anchor receipts for both ballots.
    await sql(
      `INSERT INTO public.vote_anchors
         (ballot_id, epoch, chain_id, contract_address, tx_hash, block_number,
          ballot_id_bytes32, bill_content_hash, head_hash, tally_hash, merkle_root, vote_count)
       VALUES
         ('${activeBallot}', 1, 31, '${CONTRACT}', '${HEX64_A}', 8400001,
          '${HEX64_B}', '${HEX64_C}', '${HEX64_D}', '${HEX64_E}', '${HEX64_B}', 12),
         ('${draftBallot}', 1, 31, '${CONTRACT}', '${HEX64_B}', 8400002,
          '${HEX64_C}', '${HEX64_D}', '${HEX64_E}', '${HEX64_A}', '${HEX64_C}', 1);`,
    );

    // Active ballot anchor is readable by anon and authenticated users.
    expect(
      await sql(asAnon + `SELECT epoch, vote_count FROM public.vote_anchors WHERE ballot_id = '${activeBallot}';`),
    ).toEqual(['1|12']);
    expect(
      await sql(asUser(bob) + `SELECT epoch FROM public.vote_anchors WHERE ballot_id = '${activeBallot}';`),
    ).toEqual(['1']);

    // Draft ballot anchor is hidden from anon and non-proposer users.
    expect(
      await sql(asAnon + `SELECT count(*) FROM public.vote_anchors WHERE ballot_id = '${draftBallot}';`),
    ).toEqual(['0']);
    expect(
      await sql(asUser(bob) + `SELECT count(*) FROM public.vote_anchors WHERE ballot_id = '${draftBallot}';`),
    ).toEqual(['0']);

    // Anon and authenticated roles cannot insert, update, or delete vote_anchors.
    await expect(
      sql(
        asAnon +
          `INSERT INTO public.vote_anchors
             (ballot_id, epoch, contract_address, tx_hash, ballot_id_bytes32,
              bill_content_hash, head_hash, tally_hash, merkle_root, vote_count)
           VALUES ('${activeBallot}', 2, '${CONTRACT}', '${HEX64_C}', '${HEX64_B}',
                   '${HEX64_C}', '${HEX64_D}', '${HEX64_E}', '${HEX64_B}', 13);`,
      ),
    ).rejects.toThrow(/permission denied/);

    await expect(
      sql(asUser(alice) + `DELETE FROM public.vote_anchors WHERE ballot_id = '${activeBallot}';`),
    ).rejects.toThrow(/permission denied/);

    await expect(
      sql(asUser(alice) + `UPDATE public.vote_anchors SET vote_count = 999 WHERE ballot_id = '${activeBallot}';`),
    ).rejects.toThrow(/permission denied/);
  });

  it('enforces hex CHECK constraints and unique (ballot_id, chain_id, epoch)', async () => {
    const [ballot] = await sql(
      `INSERT INTO public.civic_proposals (kind, title, status)
       VALUES ('community_proposal', 'Constraint Ballot', 'active')
       RETURNING id;`,
    );

    // Rejects malformed tx_hash.
    await expect(
      sql(
        `INSERT INTO public.vote_anchors
           (ballot_id, epoch, chain_id, contract_address, tx_hash,
            ballot_id_bytes32, bill_content_hash, head_hash, tally_hash, merkle_root, vote_count)
         VALUES ('${ballot}', 1, 31, '${CONTRACT}', 'not-a-tx-hash',
                 '${HEX64_B}', '${HEX64_C}', '${HEX64_D}', '${HEX64_E}', '${HEX64_B}', 1);`,
      ),
    ).rejects.toThrow(/check constraint/);

    // First epoch succeeds.
    await sql(
      `INSERT INTO public.vote_anchors
         (ballot_id, epoch, chain_id, contract_address, tx_hash,
          ballot_id_bytes32, bill_content_hash, head_hash, tally_hash, merkle_root, vote_count)
       VALUES ('${ballot}', 1, 31, '${CONTRACT}', '${HEX64_D}',
               '${HEX64_B}', '${HEX64_C}', '${HEX64_D}', '${HEX64_E}', '${HEX64_B}', 5);`,
    );

    // Duplicate (ballot_id, chain_id, epoch) is rejected.
    await expect(
      sql(
        `INSERT INTO public.vote_anchors
           (ballot_id, epoch, chain_id, contract_address, tx_hash,
            ballot_id_bytes32, bill_content_hash, head_hash, tally_hash, merkle_root, vote_count)
         VALUES ('${ballot}', 1, 31, '${CONTRACT}', '${HEX64_E}',
                 '${HEX64_B}', '${HEX64_C}', '${HEX64_D}', '${HEX64_E}', '${HEX64_B}', 5);`,
      ),
    ).rejects.toThrow(/unique constraint/);
  });
});
