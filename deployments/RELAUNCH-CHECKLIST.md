# DAO relaunch: checks before Step E

Live state read on 2026-12-30. Every step marked **owner** needs Sam's approval first.

## 1. Voting and enrolment return 403 on the live domain (UTP-5)

The same browser sent the same signed-out request to both hosts:

| Host | `/api/propose`, `/api/vote` |
|---|---|
| `unitingthepeople.org` (through the Cloudflare proxy) | 403, BotID says bot |
| `utp-beta.vercel.app` (straight to Vercel) | 401, passes BotID and asks for sign-in |

**Recommended (owner): make the apex and `www` records DNS-only.** Vercel already serves a valid
certificate for both names, so no certificate wait is expected. The change is one flag per record:

```bash
Z=9402cd5d83787b7b6cf61f01fabfa1df
for R in cf620f4a495b2dd4e17083104d057a06 7fae81c6309b0254db43c21c7d3add22; do  # apex A, www CNAME
  curl --fail -X PATCH "https://api.cloudflare.com/client/v4/zones/$Z/dns_records/$R" \
    -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" -H 'Content-Type: application/json' \
    --data '{"proxied":false}'
done
```

- Undo: the same command with `{"proxied":true}`.
- Lost: Cloudflare's caching, firewall and origin hiding for the website. Mail records do not change.
- Check after: a signed-out POST from a browser on `unitingthepeople.org` returns 401, not 403.

**Not recommended: log the BotID verdict and let the request through.** In `src/lib/edgeGuard.ts`:

```diff
-  if (bot.isBot) return NextResponse.json({ message: 'Access denied' }, { status: 403 });
+  if (bot.isBot) console.warn('BotID flagged request; allowing', { rule });
```

Vercel has no firewall configuration for this project, so the `vote` and `propose` rate-limit rules do
not exist and `checkRateLimit` never limits anything. This option would leave no bot protection.
Create both rules (owner) whichever option is chosen.

## 2. Database (owner)

`20261223010000_alpha_testers_humanpass.sql` is **not applied** in production. The enrolment routes
fail until it is. The objects it relies on (`user_profiles`, `is_moderator()`, one moderator) exist.

Undo, only before anyone enrols, because it deletes every approval:

```sql
DROP FUNCTION public.request_alpha_tester_access(text, text), public.list_alpha_testers(),
  public.set_alpha_tester_status(uuid, text, text), public.claim_alpha_tester_attestation(text, text),
  public.record_alpha_tester_mint_tx(text);
DROP TABLE public.alpha_tester_approvals;
```

## 3. GitHub environment `rsk-testnet` (owner)

Set already: `DEPLOYER_PRIVATE_KEY`, `GUARDIAN_ADDRESS`, `RSK_TESTNET_RPC_URL`, `RSK_TESTNET_VOTING_PERIOD`.

**Missing, so the deploy stops before its first transaction:** `HUMANPASS_ATTESTOR_ADDRESS`,
`ROOT_POSTER_ADDRESS`, `STEWARD_ADDRESSES`, `MAX_PER_CLAIM_UTP`.

- `RSK_TESTNET_VOTING_PERIOD` is 90 blocks, about 45 minutes. The script's default is 2880, about a day.
- `signer-manifest.json` describes the November DAO. It lists no attestor, root poster or stewards.
  The attestor and root poster need new accounts: they must differ from each other, the deployer and the guardian.
- The deployer holds about 0.0005 tRBTC. The script needs about 0.0002 at the gas price read that day.

## 4. Vercel, after the deploy (owner)

`HUMANPASS_ATTESTOR_PRIVATE_KEY` (server only) must match `HUMANPASS_ATTESTOR_ADDRESS`, and
`NEXT_PUBLIC_HUMANPASS_ADDRESS` must be the new contract. If the key, contract or chain do not match,
`/api/dao/attest` returns 503 and the tester's single attestation is not used up. Whether these are set was not checked.

**Point governance at the new contracts in the same change.** Any of these left unset falls back to the
November DAO in `rskTestnet.json` (`src/lib/contracts.ts`), where new testers cannot vote:

| Vercel variable | Name in `rskTestnet-relaunch.json` |
|---|---|
| `NEXT_PUBLIC_GOVERNOR_ADDRESS` | `GovernancePlugin` |
| `NEXT_PUBLIC_TIMELOCK_ADDRESS` | `UtPTimelock` |
| `NEXT_PUBLIC_APP_CONFIG_ADDRESS` | `AppConfig` |
| `NEXT_PUBLIC_HUMANPASS_ADDRESS` | `HumanPass` |
| `NEXT_PUBLIC_UTP_TOKEN_ADDRESS` | `UTPGenesisToken` |

`NEXT_PUBLIC_*` values are fixed at build time, so redeploy after setting them. Then check that `/governance`
shows the new governor address.

## 5. Accepted risk to sign off: wallets are not proven (owner)

The API does not ask testers to prove they control the wallet they name:

- An approved tester can have their pass minted to someone else's wallet, or have a wallet recorded first.
  The real owner then gets a 409.
- An attested tester can record a transaction hash that is not theirs, which blocks its real sender from recording it.

No votes or funds can be taken: a pass cannot be transferred and only the wallet's owner can vote with it.
A moderator can revoke and re-approve the account to clear it; a pass already minted also needs an on-chain
`revoke` through a DAO vote. For a closed alpha where a moderator approves each person this is tolerable.
Before open enrolment, require a signed message (EIP-191) from the wallet. That needs a change to the enrolment page too.

## 6. Order

1. Merge the code, then apply the migration in section 2.
2. Fix DNS (section 1) and create the rate-limit rules.
3. Set the variables in section 3, then run `deploy-rsk-testnet.yml`.
4. Commit `rskTestnet-relaunch.json` from the workflow artifact, and set the Vercel values in section 4.
5. Smoke test: mint one HumanPass and cast one vote on `unitingthepeople.org`.

Undoing a deploy: contracts cannot be removed. Point all five Vercel addresses back to their previous values and redeploy; the
November DAO stays recorded in `rskTestnet.json`.
