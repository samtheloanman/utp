# Post-merge audit: PRs #68, #69, #71 (2026-12-27)

Production: `dpl_93Ec5QXvVzQVfRi1q8KZY6snBnbP`, commit `85729d6`. Supabase project `tuajgdhslxqmiaehsend`.

## Findings

| # | Severity | Finding | Root cause | Status |
|---|----------|---------|------------|--------|
| 1 | P0 | `POST /api/vote` and `/api/propose` return 403 on unitingthepeople.org | BotID (#31, 2026-12-09) rejects traffic on the Cloudflare-proxied domain. Same browser gets 401 on utp-beta.vercel.app | UTP-5, needs approval (DNS change) |
| 2 | High | Home shows 20 of 35 open ballots | `/api/ballot/list` defaults to 20; #69 added 24 newer ballots | Fixed (UTP-6) |
| 3 | High | Pages render 811px wide on a 412px phone | Header nav does not scroll or shrink; `/minds` had further overflow | Fixed (UTP-6) |
| 4 | Low | `/api/minds/debate` returns 500 for body `null` | No null guard | Fixed (UTP-6) |
| 5 | Low | `/minds` search with no match shows a blank grid | No empty state | Fixed (UTP-6) |
| 6 | Low | Two e2e assertions stale (coverage heading, Governance link on home) | Specs not updated with the UI | Fixed (UTP-6) |

## Checked

| Area | Result |
|------|--------|
| Lint, typecheck, Vitest, Hardhat (240), standards, on `85729d6` | pass |
| Ruff | 38 errors, none in files changed by #68/#69/#71 |
| Schema | 24 regional topics with 4 options each; no unindexed foreign keys; five editorial RPCs are moderator-guarded with pinned `search_path`, no anon execute |
| Supabase advisors | security: INFO/WARN only (no bypass proven); leaked-password protection is off |
| Migration history | repo `20261226000000`/`20261226010000` recorded in prod as `20261227133902`/`20261227134030` |
| Vercel runtime errors, 3h | none |
| 24 routes, desktop | no page errors, broken images, empty links or dead buttons (first 45 buttons per page); 443 internal links resolve |
| External links | some publisher 403s to automated requests |
| Original console report (HDR 503, GSAP targets, WebGL loss) | not reproduced |
| Hero slider | 5 tabs, unmute, mute, pause, resume, skip, source drawer pause and resume all work |
| Biography shorts | 3 load metadata, 60s, 720x1280 |
| Unauthenticated editorial, syndicate, moderate | 401 |
| Signed-out ballot vote | 401, sign-in dialog opens |
| Roster | 2,000 entries, no duplicate names; a small sample looked real, not exhaustively verified |

## Not checked

- Signed-in flows (vote receipt, proposal, comments, moderation, editorial publish): no test account, no production writes.
- `news_editorial_articles` is empty, so `/news/feed.xml` and `feed.json` have 0 items and no article page could be exercised.
- Audio quality and factual accuracy of video narration and debate text.

## Notes, not changed

- `/api/ballot/vote` has no BotID or rate-limit guard, unlike `/api/vote`.
- `/api/ballot/list` caps at 50 and there are 35 open ballots; pagination is needed soon.
- `/api/minds/debate` silently substitutes suggested minds for unknown slugs.
- Production e2e from a headless browser gets 403 from BotID by design, so the write-refusal specs cannot pass against production.
