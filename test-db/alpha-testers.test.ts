import { describe, it, expect } from 'vitest';
import { sql, asUser, asAnon, makeUsers } from './psql';

const quiet = '\\g /dev/null\n';
const WALLET_A = '0x70997970C51812dc3A010C7d01b50e0d17dc79C8';
const WALLET_B = '0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC';
const NULLIFIER_A = `0x${'aa'.repeat(32)}`;
const NULLIFIER_B = `0x${'bb'.repeat(32)}`;
const TX_A = `0x${'11'.repeat(32)}`;

async function makeModerator(): Promise<string> {
  const [mod] = await makeUsers(1);
  await sql(`INSERT INTO private.moderators (user_id) VALUES ('${mod}');`);
  return mod;
}

describe('alpha_tester_approvals RLS and RPC lifecycle', () => {
  it('blocks anon access and direct writes while isolating rows per user', async () => {
    const [alice, bob] = await makeUsers(2);
    const mod = await makeModerator();

    await sql(asUser(alice) + `SELECT public.request_alpha_tester_access('${WALLET_A}', 'Alice test') ${quiet}`);

    await expect(sql(asAnon + `SELECT count(*) FROM public.alpha_tester_approvals;`)).rejects.toThrow(
      /permission denied/,
    );
    await expect(
      sql(
        asUser(alice) +
          `INSERT INTO public.alpha_tester_approvals (user_id, status) VALUES ('${alice}', 'approved');`,
      ),
    ).rejects.toThrow(/permission denied/);
    await expect(
      sql(asUser(alice) + `UPDATE public.alpha_tester_approvals SET status = 'approved';`),
    ).rejects.toThrow(/permission denied/);

    expect(await sql(asUser(alice) + `SELECT status FROM public.alpha_tester_approvals;`)).toEqual([
      'pending',
    ]);
    expect(await sql(asUser(bob) + `SELECT count(*) FROM public.alpha_tester_approvals;`)).toEqual([
      '0',
    ]);
    expect(
      await sql(asUser(mod) + `SELECT count(*) FROM public.alpha_tester_approvals WHERE user_id = '${alice}';`),
    ).toEqual(['1']);
  });

  it('refuses non-moderators on list/approve/revoke and allows moderators', async () => {
    const [alice, bob] = await makeUsers(2);
    const mod = await makeModerator();

    await expect(sql(asUser(bob) + `SELECT public.list_alpha_testers();`)).rejects.toThrow(
      /moderators only/,
    );
    await expect(
      sql(asUser(bob) + `SELECT public.set_alpha_tester_status('${alice}', 'approved', NULL);`),
    ).rejects.toThrow(/moderators only/);

    const [status] = await sql(
      asUser(mod) + `SELECT public.set_alpha_tester_status('${alice}', 'approved', 'Verified')->>'status';`,
    );
    expect(status).toBe('approved');
  });

  it('allows one attestation claim per approved tester, blocks concurrent/repeat claims, and supports revoke + re-approve recovery', async () => {
    const [alice, bob] = await makeUsers(2);
    const mod = await makeModerator();

    // Unapproved user cannot claim
    await expect(
      sql(asUser(alice) + `SELECT public.claim_alpha_tester_attestation('${WALLET_A}', '${NULLIFIER_A}');`),
    ).rejects.toThrow(/not an approved alpha tester/);

    await sql(asUser(mod) + `SELECT public.set_alpha_tester_status('${alice}', 'approved', NULL) ${quiet}`);
    await sql(asUser(mod) + `SELECT public.set_alpha_tester_status('${bob}', 'approved', NULL) ${quiet}`);

    // Parallel race: only one succeeds
    const race = await Promise.allSettled(
      Array.from({ length: 5 }, () =>
        sql(asUser(alice) + `SELECT public.claim_alpha_tester_attestation('${WALLET_A}', '${NULLIFIER_A}') ${quiet}`),
      ),
    );
    expect(race.filter((r) => r.status === 'fulfilled')).toHaveLength(1);

    // Repeat claim fails
    await expect(
      sql(asUser(alice) + `SELECT public.claim_alpha_tester_attestation('${WALLET_A}', '${NULLIFIER_A}');`),
    ).rejects.toThrow(/attestation already issued/);

    // Bob cannot claim Alice's already-bound wallet
    await expect(
      sql(asUser(bob) + `SELECT public.claim_alpha_tester_attestation('${WALLET_A}', '${NULLIFIER_B}');`),
    ).rejects.toThrow(/already bound/);

    // A nullifier recorded by one tester never blocks another tester's claim.
    await sql(
      asUser(bob) + `SELECT public.claim_alpha_tester_attestation('${WALLET_B}', '${NULLIFIER_A}') ${quiet}`,
    );
    await sql(asUser(mod) + `SELECT public.set_alpha_tester_status('${bob}', 'revoked', NULL) ${quiet}`);

    // Record mint tx
    const [tx] = await sql(
      asUser(alice) + `SELECT public.record_alpha_tester_mint_tx('${TX_A}')->>'pass_tx_hash';`,
    );
    expect(tx).toBe(TX_A);

    // Revoke blocks self-request and attestation
    await sql(asUser(mod) + `SELECT public.set_alpha_tester_status('${alice}', 'revoked', 'Lost key') ${quiet}`);
    await expect(
      sql(asUser(alice) + `SELECT public.request_alpha_tester_access('${WALLET_B}', 'retry');`),
    ).rejects.toThrow(/revoked/);
    await expect(
      sql(asUser(alice) + `SELECT public.claim_alpha_tester_attestation('${WALLET_B}', '${NULLIFIER_A}');`),
    ).rejects.toThrow(/not an approved alpha tester/);

    // Re-approve clears attestation state for one fresh recovery claim to WALLET_B
    await sql(asUser(mod) + `SELECT public.set_alpha_tester_status('${alice}', 'approved', 'Recovered') ${quiet}`);
    const [recoveredWallet] = await sql(
      asUser(alice) +
        `SELECT public.claim_alpha_tester_attestation('${WALLET_B}', '${NULLIFIER_A}')->>'wallet_address';`,
    );
    expect(recoveredWallet).toBe(WALLET_B);
  });
});
