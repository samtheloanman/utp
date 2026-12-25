# UTP Frontier Civic Pillars & Stalled-Work Reconciliation Spec (CUS-1087)

**Date:** 2026-12-25  
**Repository:** `samtheloanman/utp`  
**Base Revision:** `origin/master` @ `e4935eb`  
**Worktree Branch:** `antigravity/CUS-1087-frontier-civic-pillars` (`.ijfw/cus-1087-frontier`)  
**Readiness Level:** `R3` (local code, tests, build, and Playwright verification in isolated worktree; `R4` PR merges & production DB migrations gated per `AGENTS.md` and `boost` rules).

---

## 1. Live-State Reconciliation: Open PRs & Stalled Work

Inspection of `origin/master` (`e4935eb`) and GitHub PR checks confirms that **nine PRs remain `OPEN` (not yet merged to `master`)**:

| PR | Branch | CI Status | Blocking / Collision Finding |
|---|---|---|---|
| `#55` | `antigravity/deps-patch-20261219` | 6/6 Green | Open dependency patch; merge before re-running `security.yml`. |
| `#59` | `antigravity/wave2-verbose-issues-civic-chat` | 6/6 Green | Migration `20261223000000_civic_proposals_ai_analysis.sql` collides in timestamp prefix with `#62`; touches `src/components/ui/Shared.tsx`. |
| `#60` | `codex/CUS-1087-security-ci` | **2 Failing** (`audit`, `dependencies`) | `npm audit --audit-level=high` fails on existing lockfile advisories (42 high, 4 critical). Must rebase after `#55` + lockfile remediation. |
| `#61` | `codex/CUS-1087-community` | 6/6 Green | Clean docs/MIT `LICENSE` addition; ready for R4 squash-merge. |
| `#62` | `codex/CUS-1087-volunteer` | 6/6 Green | Migration `20261223000000_volunteer_signups.sql` collides in timestamp prefix with `#59`; rename timestamp before applying both to prod Supabase. |
| `#63` | `codex/CUS-1087-testnet` | 6/6 Green | Clean `/token` and `/stablecoin` Testnet Phase cards; ready for R4 squash-merge. |
| `#64` | `antigravity/UTP-dao-stepD-anon-votes` | 6/6 Green | Migration `20261223020000_anonymous_opinion_votes.sql`; touches `BallotDetail.tsx` and `VotePanel.tsx`. |
| `#65` | `antigravity/UTP-dao-stepC-enrol` | 6/6 Green | Migration `20261223010000_alpha_testers_humanpass.sql`; touches `/governance`. |
| `#66` | `antigravity/UTP-legislative-atlas-census` | 6/6 Green | Read-only Legislative Atlas Stage 2/3 source census artifacts. |

---

## 2. Scope & Architecture (8 Pillars)

Strict one-way module layering (`docs/CODING_STANDARDS.md`):
`contracts/ & src/data/ -> src/lib/civic/ -> src/app/api/ -> src/components/ & src/app/`

1. **AI Legislation Breakdown & Relationships (`/learn/ai`, `src/data/aiLegislation.ts`, `AiLegislationExplorer.tsx`)**:
   - Primary-sourced comparison of EU AI Act (Reg. 2024/1689), US Federal NIST AI RMF 1.0 + sectoral enforcement, US State statutes (CO SB 24-205, CA SB 942 / AB 2013), Council of Europe AI Convention (CETS 225), OECD / Bletchley-Seoul commitments, and China CAC Generative AI rules.
   - Explicit typed cross-jurisdiction relationships (`harmonizes`, `operationalizes`, `diverges`, `extends`) + 4-plank Citizen AI Legislation Blueprint.
2. **Bitcoin Layer-2, Post-Quantum Encryption (PQE) Transition & AutoResearch (`/learn/bitcoin`, `/api/autoresearch/bitcoin`, `bitcoinAutoresearch.ts`)**:
   - Honest Chain 31 (Rootstock Testnet) deployed contract ledger (`deployments/rskTestnet.json`) + explicit Chain 30 Mainnet & PQE gates.
   - UTXO quantum exposure taxonomy + Hybrid `secp256k1` + NIST FIPS 204 (ML-DSA) / FIPS 205 (SLH-DSA) + ZK batch anchor architecture (`GovernancePlugin.castVoteHybrid` + `VoteAnchor`).
   - Deterministic AutoResearch comparator scoring candidate Bitcoin L2, PQE, and hash-power verification architectures across weighted threat scenarios, paired with a structured 4-phase weight-responsive execution roadmap (`executionRoadmap`: Chain 31 `IPQVerifier` & UTXO hygiene -> ZK-aggregated FIPS 204/205 witness compression & P2QRH vaults -> AuxPoW/STARK/Stratum V2 hash-power verification -> external audit & Chain 30 Mainnet cutover).
3. **Priority Ballot Voting on `/` & `/issue/[uuid]` (`priorityBallots.ts`, `/api/ballot/list`, `seed-priority-ballots.ts`, `20261225120000_hosted_debates_and_spectrum_polls.sql`)**:
   - Seeds flagship `civic_proposals` (`kind = 'data_poll'`) priority ballots and options for AI Legislation Architecture, Bitcoin Layer-2 & Post-Quantum Encryption Transition, Legislative Single-Subject Anti-Corruption, and Cost-of-Living Reform with zero genesis tallies so `verify_ballot_chain()` and `verify_tallies()` hold across `cast_vote()`, plus clean placeholder-env fallback in `GET /api/ballot/list`.
4. **Hosted Debates Arena (`/debates`, `/api/debates`, `debateArena.ts`, `DebateArenaClient.tsx`, `20261225120000_hosted_debates_and_spectrum_polls.sql`)**:
   - Host-a-Debate submission + structured cited argument rounds (`for`, `against`, `synthesis`) requiring valid `https://` source citations, enriched automatically with `src/lib/bias-map.ts` source profiles.
   - Pre-debate vs. Post-debate opinion-shift stance tracker (`Off-chain sentiment`) backed by PostgreSQL RLS + `SECURITY DEFINER` RPCs (`list_hosted_debates`, `create_hosted_debate`, `add_hosted_debate_argument`, `record_hosted_debate_stance`) with keyed HMAC voter-commitment deduplication/stance-replacement and zero raw IP storage.
5. **Past Enacted Legislation Fraud/Corruption Audit (`/audit`, `/api/audit/legislation`, `legislativeAudit.ts`)**:
   - Post-enactment audit dossiers grounded in Inspector General (OIG) and GAO records showing oversight gaps, procurement waiver abuse, and statutory remedies.
6. **New Legislation Fraud & Corruption Risk Scanner & Stored-Bill Prefill (`/audit`, `/bill/[id]`, `/api/audit/legislation`)**:
   - Deterministic 6-vector clause & process risk analyzer (omnibus rider bundling, no-bid procurement waivers, missing IG/sunset clauses, special-interest carve-outs, beneficial-ownership opacity, missing fiscal notes) with clause-level negation/prohibition guards, plus direct stored-bill prefill (`buildBillAuditHref` on `/bill/[id]` -> URL query parsing in `LegislativeAuditClient`).
7. **People-First Legislation Promoter (`/audit`, `/propose`, `/bills`)**:
   - 5-point People's Charter scorecard, clean-bill showcase, copyable cited citizen brief, and full `/propose` title + sourceUrl + description prefill integration.
8. **Community Left–Right Spectrum Meter (`/api/polls/spectrum`, `spectrumPolling.ts`, `LeftRightMeter.tsx`, `20261225120000_hosted_debates_and_spectrum_polls.sql`)**:
   - 5-band political spectrum calibration (`Left`, `Center-Left`, `Center`, `Center-Right`, `Right`) computing Raw Tally, Equal-Band Reweighted Tally, Sample Balance Index, and Cross-Spectrum Bridging Consensus Score (`Off-chain sentiment · Spectrum-calibrated`), backed by PostgreSQL RLS + `cast_spectrum_poll_vote` RPC with per-voter HMAC deduplication/vote-replacement.
9. **Frontier Frontend & Interactive Civic Deck (`/deck`, `utp-visual-explainer.html`, `/`, `TopBar`)**:
   - Interactive 8-slide civic glass-teal presentation at `/deck` with keyboard navigation, live architecture telemetry, and zero retired dark/purple `uBTC` tokens across both `/deck` and `utp-visual-explainer.html`.

---

## 3. Acceptance Criteria

- **A1 (AI Legislation):** `vitest run src/data/aiLegislation.test.ts src/app/learn/page.test.tsx` exits `0`.
- **A2 (Bitcoin L2/PQE AutoResearch):** `vitest run src/lib/civic/bitcoinAutoresearch.test.ts src/app/api/autoresearch/bitcoin/route.test.ts` exits `0`.
- **A3 (Hosted Debates):** `vitest run src/lib/civic/debateArena.test.ts src/app/api/debates/route.test.ts src/app/debates/page.test.tsx` exits `0`.
- **A4 (Legislative Audit & Promoter):** `vitest run src/lib/civic/legislativeAudit.test.ts src/app/api/audit/legislation/route.test.ts src/app/audit/page.test.tsx` exits `0`.
- **A5 (Left–Right Spectrum Meter):** `vitest run src/lib/civic/spectrumPolling.test.ts src/app/api/polls/spectrum/route.test.ts src/components/civic/LeftRightMeter.test.tsx` exits `0`.
- **A6 (Deck & Brand Invariants):** `vitest run src/app/deck/page.test.tsx` exits `0`; `utp-visual-explainer.html` has zero `#8b5cf6` / `uBTC` tokens.
- **A7 (Full Repo Fast Gate & Build):** `npm run ci:fast` and `npm run build` exit `0` with `0` skipped/weakened tests.
- **A8 (Live Browser Proof):** Playwright E2E verifies `/`, `/learn/ai`, `/learn/bitcoin`, `/debates`, `/audit`, and `/deck` with `0` uncaught errors.
