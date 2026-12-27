# Post-merge audit: PRs #68, #69, #71 (2026-12-27)

**"Ski mask" read as "schema". No 100x receipt: the `100x` CLI is not installed. Nothing here is deployed; fixes are in PR #72.**

Production: `dpl_93Ec5QXvVzQVfRi1q8KZY6snBnbP`, commit `85729d6`. Supabase project `tuajgdhslxqmiaehsend`.

## Findings

| # | Severity | Finding | Root cause | Status |
|---|----------|---------|------------|--------|
| 1 | P0 (cause is a hypothesis) | `POST /api/vote` and `/api/propose` return 403 on unitingthepeople.org | Likely: BotID (#31, 2026-12-09) rejects traffic arriving through the Cloudflare proxy. A signed-in Chrome session (auth accepted by `/api/ballot/vote`) gets 403; the same browser gets 401, not 403, on utp-beta.vercel.app. Topic ballots are not affected | UTP-5, needs approval (DNS change) |
| 2 | High | Home shows 20 of 35 open ballots | `/api/ballot/list` defaults to 20; #69 added 24 newer ballots | Fixed in PR #72, not deployed |
| 3 | High | Pages render 811px wide on a 412px phone | Header nav does not scroll or shrink; `/minds` had further overflow | Fixed in PR #72, not deployed |
| 4 | Low | `/api/minds/debate` returns 500 for body `null` | No null guard | Fixed in PR #72, not deployed |
| 5 | Low | `/minds` search with no match shows a blank grid | No empty state | Fixed in PR #72, not deployed |
| 6 | Medium | Topic cards link unrelated news (US grid topic linked a foreign desk story) | Any single substring hit from any desk counted | Fixed in PR #72, not deployed |
| 7 | Low | Two e2e assertions stale (coverage heading, Governance link on home) | Specs not updated with the UI | Fixed in PR #72, not deployed |

## Checked

| Area | Result |
|------|--------|
| Lint, typecheck, Vitest, Hardhat (240), standards, on `85729d6` | pass |
| Ruff | 38 errors, none in files changed by #68/#69/#71 |
| Schema | 24 regional topics with 4 options each; no unindexed foreign keys; five editorial RPCs are moderator-guarded with pinned `search_path`, no anon execute |
| Supabase advisors | security: INFO/WARN only (no bypass proven); leaked-password protection is off |
| Migration history | repo `20261226000000`/`20261226010000` recorded in prod as `20261227133902`/`20261227134030` |
| Vercel runtime errors, 3h | none |
| 24 routes, desktop | no page errors, broken images or empty links; all buttons on `/`, `/topics`, `/news`, `/minds` clicked, only the "Top" button showed no change; 443 internal links resolve |
| External links | some publisher 403s to automated requests |
| Original console report (HDR 503, GSAP targets, WebGL loss) | not reproduced |
| Hero slider | 5 tabs, unmute, mute, pause, resume, skip, source drawer pause and resume all work |
| Biography shorts | 3 load metadata, 60s, 720x1280 |
| Unauthenticated editorial, syndicate, moderate | 401 |
| Signed-out ballot vote | 401; home opens the sign-in dialog, `/topics` shows an inline sign-in note |
| Run debate button | POST 200, typed question appears in the turns |
| Topic and option ids | 24 topics and 96 options in code match production |
| e2e on a local build of the branch (BotID off) | 30 passed, 6 skipped (signed-in, no account) |
| Roster | 2,000 entries, no duplicate names; about 20 sampled across both halves looked real, not fact-checked |
| Thumbnail host allowlist | internal and unlisted image URLs render the fallback card |
| Avatar injection | a script tag as slug is not echoed into the SVG |
| Topic news on live data | cards with links 24 to 23 of 24, links 72 to 60; US grid card lost the two foreign stories; 12 card images load before and after |

## Not checked

- Signed-in flows (vote receipt, proposal, comments, moderation, editorial publish): no test account, no production writes.
- `news_editorial_articles` is empty, so `/news/feed.xml` and `feed.json` have 0 items and no article page could be exercised.
- P0 evidence is one browser on two hostnames. No bill votes or proposals exist since 2026-12-09, which fits but proves little at this traffic. Vercel docs say a proxy hides the visitor IP; they do not name BotID.
- Topic news matching is still keyword-only: an on-desk roundup can match on one word.
- No BotID warning appeared in the last 30 minutes of runtime logs.
- `clean-code-guard` and `test-guard` are not installed here, so neither ran.
- Audio quality and factual accuracy of video narration and debate text.

## Notes, not changed

- Repo migration versions differ from production, so a `supabase db push` would retry both.
- `HeroCanvas` is dead code, `/events` redirects to `/bills`, and `/governance` has no inbound link since #56 removed it from the nav.
- On phones the header scrolls sideways; Sign In is at the far end of the strip.

- `/api/ballot/vote` has no BotID or rate-limit guard, unlike `/api/vote`.
- `/api/ballot/list` caps at 50 and there are 35 open ballots; pagination is needed soon.
- `/api/minds/debate` silently substitutes suggested minds for unknown slugs.
- Production e2e from a headless browser gets 403 from BotID by design, so the write-refusal specs cannot pass against production.
