# Uniting The People DAO: testnet relaunch spec

Date: 2026-12-06. Status: DRAFT for owner review. No code changes yet.

## 1. Decisions already made (owner, 2026-11-30)

- Voting: one verified human, one vote. Token balance adds no voting power.
- UTP role: reputation and rewards.
- Distribution: earned through civic participation, capped per person. No sale.
- Supply: 1,000,000,000 UTP: 60% community rewards over about 10 years, 25% DAO treasury, 10% contributors (4-year vest, 1-year cliff), 5% liquidity and partners.
- Chain: relaunch on Rootstock testnet (chain 31) as "Uniting The People" / `UTP`, closed alpha, external audit, then mainnet.

## 2. Current state

- Deployed 2026-11-21 on chain 31 (`deployments/rskTestnet.json`): `DAO`, `UTPToken`, `UtPTimelock`, `GovernancePlugin`, `Treasury`, `PluginRegistry`, `AppConfig`.
- The deployed token is named "Universal Transaction Protocol" and counts votes by balance. Both require a redeploy.
- `GovernancePlugin` is OpenZeppelin Governor and takes any `IVotes`, so one-human voting mostly means passing it a different vote source.
- `/token` is a placeholder. `/governance` reads the chain.

## 3. Design

### 3.1 HumanPass (new)

Non-transferable ERC-721 with OpenZeppelin `ERC721Votes`.

- One per verified human. `mint(to, nullifierHash, deadline, attestorSig)` checks an EIP-712 attestation bound to chain, contract and recipient. A used `nullifierHash` reverts.
- Transfers and approvals revert. Mint self-delegates; `delegate` and `delegateBySig` both revert in v1 (no proxy voting).
- `revoke(tokenId)` and attestor rotation are timelock-only. The guardian can pause minting but cannot mint or revoke.
- Wallet recovery: revoke, then re-attest to a new wallet.

### 3.2 Personhood verification

World's documentation lists no World ID verifier on Rootstock (checked 2026-12-06). So proofs are verified off-chain:

1. The app collects an IDKit proof.
2. The server posts it to `POST https://developer.world.org/api/v4/verify/{rp_id}` and requires `success` and the expected `environment`.
3. The server stores the nullifier with `UNIQUE (nullifier, action)` and signs the HumanPass attestation.

v1 accepts one credential type only (`proofOfHuman`). Accepting several risks one person enrolling once per type; whether nullifiers match across types is unverified. Verification pricing is also unverified.

Trust assumption: whoever holds the attestor key can create voters. Controls: key held outside the app repository, a mint rate limit on-chain (per day), public mint events, timelock rotation, guardian pause.

### 3.3 Governance changes

- Vote source: `HumanPass`.
- Quorum: the greater of 10% of passes at the snapshot and an absolute floor (3 for alpha), so a very small electorate cannot pass proposals alone.
- Proposing requires a HumanPass and a minimum earned reputation (3.5). Genesis proposers are named at deploy, otherwise nobody can propose before rewards start.
- Testnet parameters: delay 1 block, period 2880 blocks (about 21 hours), timelock 1 hour. Mainnet: timelock at least 48 hours.
- Post-quantum hybrid mode stays off.

### 3.4 UTP token and genesis

`ERC20("Uniting The People", "UTP")`. The full 1B is minted once in the constructor to the four holders below. There is no mint function (proposed; see open question 5).

Deploy order: the token mints to `RewardsDistributor`, which needs the token address, so the distributor is deployed first and takes the token through a one-time `setToken`.

| Bucket | UTP | Holder |
|---|---|---|
| Community rewards | 600M | `RewardsDistributor` |
| Treasury | 250M | timelock |
| Contributors | 100M | OpenZeppelin vesting wallets with cliff; unassigned amounts stay with the timelock |
| Liquidity and partners | 50M | timelock, unused until legal review |

### 3.5 Rewards and reputation

- `RewardsDistributor`: weekly Merkle epochs. On-chain limits: 60M per year, a per-claim maximum, and claims only by HumanPass holders, once per epoch per pass.
- A root becomes claimable 48 hours after posting; the guardian or timelock can cancel it first.
- Reputation is `earned[passId]`: lifetime UTP claimed. It cannot be bought or transferred, so buying UTP never unlocks proposing, moderation or expert roles.
- Earning actions for alpha: voting on a ballot, a proposal that cites sources, rating a fact-check. Weights and the per-person cap live in a reviewed config file, and each epoch publishes its input list.

### 3.6 Off-chain ballots

The Supabase vote ledger stays as the non-binding sentiment layer. UI labels each surface "opinion" or "binding".

## 4. Known limits

- On-chain votes are public and tied to a wallet. This is not secret ballot; private voting stays on the research track and must be disclosed in the UI.
- The attestor is a central point of trust until a verifier exists on the chain used.
- Requiring Orb verification limits who can join the alpha.
- Securities and privacy review by counsel is needed before mainnet.

## 5. Build order and acceptance

| Phase | Work | Accepted when |
|---|---|---|
| A | `HumanPass`, token, governance changes, deploy script | Contract tests: transfer and delegate revert, duplicate nullifier reverts, bad or expired signature reverts, quorum floor, one vote per pass |
| B | `RewardsDistributor`, vesting | Tests: yearly cap, per-claim cap, double claim, cancelled root |
| C | Verification API, nullifier table, enroll UI, `/token` page | Staging World ID enrolls once; a second attempt is refused |
| D | Testnet relaunch, explorer verification, runbook, retire old addresses | One proposal goes propose, vote, queue, execute |
| E | Closed alpha | At least 10 verified humans and one reward epoch claimed |
| F | External audit, legal review | Findings resolved or accepted; only then mainnet |

## 6. Open questions for the owner

1. Alpha credential: Orb only (`proofOfHuman`, strongest) or NFC passport (`passport`)? Recommended: Orb if testers can reach one, else passport. Pick one.
2. Should UTP be transferable at launch? Recommended: yes, since reputation is separate; counsel to confirm.
3. Who holds the attestor and guardian keys?
4. Genesis proposers and contributor allocations.
5. Minting: section 3.4 proposes minting all 1B once with no mint function, which fixes the supply. When choosing the split, the owner did not pick the "fixed supply, no future mint" option, so this needs an explicit yes. Alternative: a timelock-only mint capped at 60M per year, never above 1B.
6. Who creates the World Developer Portal app and `rp_id`? Creating the account needs owner approval, and phase C cannot start without it.
