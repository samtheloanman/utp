# Uniting The People DAO: testnet relaunch spec

Date: 2026-12-06. Status: owner decisions locked 2026-12-06. No code changes yet.

## 1. Locked decisions (owner, 2026-11-30 and 2026-12-06)

- Voting: the HumanPass is one person, one vote. UTP balance adds no voting power.
- UTP (1,000,000,000): reputation and rewards. A separate utility token may come later and is out of scope.
- Supply: no `mint()` function. The constructor mints 1B into four buckets: 60% community rewards (60M per year release cap), 25% treasury, 10% contributors (4-year vest, 1-year cliff), 5% liquidity and partners. No sale.
- Transfers: off at launch, except reward claims, vesting and treasury grants. A DAO vote may unlock them after legal review.
- Alpha binding votes: testers approved by hand, each with a wallet. No identity-provider gate yet.
- Opinion ballots: any signed-in user. Anonymous visitors may also vote on opinions, counted separately.
- Proposals: any signed-in user off-chain (`/propose`). Binding on-chain proposals need reputation or a named steward role.
- Contributors: alpha reputation, plus vested grants from the 10% contributor share.
- Keys: fleet-held accounts on testnet only. Before mainnet or real funds, a 3-of-5 Safe (hardware wallets) is the guardian (veto only). The timelock stays self-administered.
- Passport and World verification: deferred to Phase 3 (mainnet readiness). Passport NFC with zero-knowledge proof first, Orb optional; Self and World Passport are compared then. The owner creates any organization account.
- Chain: relaunch on Rootstock testnet (chain 31) as "Uniting The People" / `UTP`, closed alpha, external audit, then mainnet.

## 2. Current state

- Deployed 2026-11-21 on chain 31 (`deployments/rskTestnet.json`): `DAO`, `UTPToken`, `UtPTimelock`, `GovernancePlugin`, `Treasury`, `PluginRegistry`, `AppConfig`.
- The deployed token is named "Universal Transaction Protocol" and counts votes by balance. Both require a redeploy.
- `GovernancePlugin` is OpenZeppelin Governor and takes any `IVotes`, so one-human voting mostly means passing it a different vote source.
- `/token` is a placeholder. `/governance` reads the chain.

## 3. Design

### 3.1 HumanPass (new)

Non-transferable ERC-721 with OpenZeppelin `ERC721Votes`.

- One per verified human. `mint(to, nullifierHash, deadline, attestorSig)` checks an EIP-712 attestation bound to chain, contract and recipient. The attestation also carries `mintNonce[nullifierHash]`, which the contract increments on every mint, so each signature works once. A `nullifierHash` that currently holds a pass reverts.
- Transfers and approvals revert. Mint self-delegates; `delegate` and `delegateBySig` both revert in v1 (no proxy voting).
- `revoke(tokenId)` and attestor rotation are timelock-only. `revoke` burns the pass and frees its `nullifierHash`, so the same person can be attested again. The guardian can pause minting but cannot mint or revoke.
- Wallet recovery: revoke, then re-attest the same `nullifierHash` to a new wallet. The nullifier is free only after the old pass is burned, so one person never holds two passes. The old wallet's attestation cannot be replayed after the revoke: its nonce is already spent.

### 3.2 Who gets a pass

Alpha: the owner approves each tester by hand. The server signs the HumanPass attestation for the approved wallet, with `nullifierHash` derived from the tester's account id, so one account gets one pass. This is a human check, not proof of personhood, and the UI says so.

Phase 3: replace hand approval with a passport proof (Self or World Passport, to be evaluated; World's documentation lists no verifier on Rootstock, checked 2026-12-06, so verification may be off-chain). Accept one provider and one credential type, so one person cannot enrol twice. Alpha passes are not carried to mainnet.

Trust assumption: whoever holds the attestor key can create voters. Controls: key held outside the app repository, a per-day mint limit on-chain, public mint events, timelock rotation, guardian pause.

### 3.3 Governance changes

- Vote source: `HumanPass`.
- Quorum: the greater of 10% of passes at the snapshot and an absolute floor (3 for alpha), so a very small electorate cannot pass proposals alone.
- Proposing requires a HumanPass and either a minimum earned reputation (3.5) or a steward role. Initial stewards are named at deploy with an expiry, otherwise nobody can propose before rewards start.
- Testnet parameters: delay 1 block, period 2880 blocks (about 21 hours), timelock 1 hour. Mainnet: timelock at least 48 hours.
- Post-quantum hybrid mode stays off.

### 3.4 UTP token and genesis

`ERC20("Uniting The People", "UTP")`. No `mint()` function exists. The constructor mints the full 1B into four separate contracts, so the split is enforced on-chain:

| Bucket | UTP | Holder | Release |
|---|---|---|---|
| Community rewards | 600M | `RewardsDistributor` | Merkle claims, at most 60M per year |
| Treasury | 250M | `Treasury` | Timelock proposals |
| Contributors | 100M | `ContributorVault` | Timelock creates vesting wallets with a 1-year cliff, 4-year vest |
| Liquidity and partners | 50M | `LiquidityVault` | Locked until legal review and a timelock proposal |

Transfer restriction: while transfers are off, `_update` allows only senders on an allow-list: `RewardsDistributor`, `Treasury`, `ContributorVault`, and vesting wallets the vault creates. The timelock can unlock transfers once; it cannot re-lock them.

Deploy order: the bucket contracts need the token address and the token needs theirs. Deploy the buckets first, then the token, then call each bucket's one-time `setToken`.

### 3.5 Rewards and reputation

- `RewardsDistributor`: weekly Merkle epochs. On-chain limits: 60M per year, a per-claim maximum, and claims only by HumanPass holders, once per epoch per pass.
- A root becomes claimable 48 hours after posting; the guardian or timelock can cancel it first.
- Reputation is `earned[passId]`: lifetime UTP claimed. It cannot be bought or transferred, so buying UTP never unlocks proposing, moderation or expert roles.
- Earning actions for alpha: voting on a ballot, a proposal that cites sources, rating a fact-check. Weights and the per-person cap live in a reviewed config file, and each epoch publishes its input list.

### 3.6 Off-chain ballots

The Supabase vote ledger stays as the non-binding opinion layer for signed-in users. UI labels each surface "opinion" or "binding".

Anonymous opinion votes are new work, since `cast_vote` requires a session:

- Stored and counted apart from signed-in votes, never binding, never rewarded.
- The server stores only a keyed hash of the IP address. The salt is per ballot and destroyed when the ballot closes. A time-based rotation would let one address vote again after each rotation.
- Rate limit and bot check before the write.
- Known limits: shared networks block real people; VPNs get around the limit.

## 4. Known limits

- On-chain votes are public and tied to a wallet. This is not secret ballot; private voting stays on the research track and must be disclosed in the UI.
- The attestor is a central point of trust, and in the alpha so is the owner's approval list.
- A passport requirement in Phase 3 excludes people without one; revisit before public launch.
- No custom post-quantum cryptography. Multisig keys, withdrawal limits and an audited emergency design come before mainnet.
- Securities and privacy review by counsel is needed before mainnet.

## 5. Build order and acceptance

| Step | Work | Accepted when |
|---|---|---|
| A | `HumanPass`, token, governance changes, deploy script | Contract tests: transfer and delegation of a pass revert (including `delegateBySig`), duplicate nullifier reverts, revoke frees the nullifier for one re-mint, a spent attestation cannot be replayed after revoke, bad or expired signature reverts, quorum floor, one vote per pass, no mint path |
| B | `RewardsDistributor`, vaults, vesting, transfer restriction | Tests: yearly cap, per-claim cap, double claim, cancelled root, blocked transfer, each allowed sender, unlock is one-way |
| C | Tester approval, attestation API, enrol UI, `/token` page | An approved tester gets one pass; an unapproved or repeat request is refused |
| D | Anonymous opinion votes | Separate counts; a repeat from one address is refused; no raw IP stored |
| E | Testnet relaunch, explorer verification, runbook, retire old addresses | One proposal goes propose, vote, queue, execute |
| F | Closed alpha | At least 10 approved testers and one reward epoch claimed |
| G | Phase 3: passport provider, 3-of-5 Safe guardian, withdrawal limits, external audit, legal review | Findings resolved or accepted; only then mainnet |

## 6. Still open

1. Names of the alpha testers and initial stewards.
2. The five Safe signers (needed before mainnet).
3. Reward weights, the per-person cap and the reputation threshold for proposing.
