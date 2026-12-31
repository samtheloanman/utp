# Independent News Intelligence & Human Editorial Gate Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the 7-part Independent News Intelligence, Fact-First Decision Layer (Jev/Kev/ClaimReview + MCDA), Cross-Story Pattern & Opposite-View Solution Engine, Postgres-enforced Human Editorial Desk (`/news/desk`), and CC-BY/Postiz-Draft Syndication pipeline.

**Architecture:** Additive domain modules under `src/lib/news/` (`sources.ts`, `rss.ts`, `decisionModel.ts`, `patterns.ts`, `analysis.ts`, `solutions.ts`, `syndication.ts`, `editorialStore.ts`) stay pure and zero-key testable, backed by an additive RLS-hardened Postgres migration (`20261226000000_independent_news_editorial_gate.sql`) using `public.is_moderator()` `SECURITY DEFINER` RPCs. Public Next.js App Router surfaces (`/news`, `/news/articles/[slug]`, `/news/feed.xml`, `/news/feed.json`) expose live multi-perspective clusters and strictly human-published articles, while `/news/desk` gates research review, human writing/approval, press packet export, and Postiz `"type": "draft"` creation.

**Tech Stack:** Next.js 15 App Router, React 19, TypeScript 5.9, Supabase PostgreSQL 16/17 (RLS + `SECURITY DEFINER` RPCs), Vitest (`test:web` + `test:db`), Playwright, Jev/Kev Decisions wire protocol + Google ClaimReview JSON-LD.

---

### Task 1: Postgres Human Editorial Gate Migration & Disposable-DB RLS Tests

**Files:**
- Create: `supabase/migrations/20261226000000_independent_news_editorial_gate.sql`
- Test: `test-db/independent-news-editorial-gate.test.ts`

- [ ] **Step 1: Write failing disposable-DB test suite (`test-db/independent-news-editorial-gate.test.ts`)** covering RLS on all 4 tables, non-moderator `42501` rejection, `published` `CHECK` constraint enforcement (`human_editor_id`, `approved_at`, `final_body >= 120`), research dossier logging (`log_news_research_dossier`), human draft editing & publishing (`finalize_editorial_article`), and syndication audit logging (`record_article_syndication`).
- [ ] **Step 2: Run `npm run test:db`** (if local Postgres is active) or unit verification to confirm RED before migration exists.
- [ ] **Step 3: Write `supabase/migrations/20261226000000_independent_news_editorial_gate.sql`** with `news_source_audits`, `news_research_dossiers`, `news_editorial_articles`, `news_syndication_logs`, RLS policies, grants, and `SECURITY DEFINER` RPCs.
- [ ] **Step 4: Run `npm run test:db` and `test-db/canonical-schema.test.ts`** to verify GREEN and 0 unprotected public tables.

### Task 2: Expanded Non-MSM + YouTube Source Registry & YouTube Atom XML Parser

**Files:**
- Modify: `src/lib/news/sources.ts`
- Modify: `src/lib/news/rss.ts`
- Modify: `src/lib/news/rss.test.ts`

- [ ] **Step 1: Write failing Vitest tests in `src/lib/news/rss.test.ts`** asserting:
  - 35+ pure-independent/nonprofit sources including `firstpost-yt` (`UCz8QaiQxApLq8sLNcszYyJw`), `breaking-points-yt`, `unherd-yt`, `reasontv-yt`, `caspianreport-yt`, `wion-yt`, `dropsite-news`, `the-lever`, `the-free-press`, `american-conservative`, `realclearinvestigations`, `icij`, etc., spanning all documented editorial lenses.
  - `npr`, `al-jazeera`, `deutsche-welle`, and `france-24` carry `fundingModel: 'public_state_funded'` and are excluded by `getIndependentSources({ includePublicBroadcasters: false })`.
  - `parseFeedXml` extracts YouTube `<entry>`, `<yt:videoId>`, `<media:group><media:description>`, and video watch URLs cleanly alongside standard RSS 2.0 and RDF feeds.
- [ ] **Step 2: Run `npx vitest run src/lib/news/rss.test.ts`** to confirm RED.
- [ ] **Step 3: Implement expanded `sources.ts` and YouTube Atom support in `rss.ts`.**
- [ ] **Step 4: Re-run `npx vitest run src/lib/news/rss.test.ts`** to confirm GREEN.

### Task 3: Fact-First Decision Model (Jev / Kev / Google ClaimReview + Deterministic MCDA/KEV)

**Files:**
- Create: `src/lib/news/decisionModel.ts`
- Test: `src/lib/news/decisionModel.test.ts`

- [ ] **Step 1: Write failing tests in `src/lib/news/decisionModel.test.ts`** covering:
  - Deterministic fact scoring (primary-doc citations `.gov` / bill numbers / DOIs boost `factScore`; clickbait/anonymous speculation lowers `factScore` and routes `kellyExpectedValue <= 0` to `'unverified_abstain'`).
  - Strict separation of `factTier` vs documented `editorialLens` (a `left_independent`, `right_independent`, `libertarian`, or `multipolar_global` source with strong primary citations achieves `verified_primary` / `fact_grounded` without ideological penalty).
  - Jev / Kev wire request builder (`buildJevQuestions`, `evaluateWithDecisionTransport`): includes mandatory `'unverified_abstain'` choice option, refuses PII/API keys before network (`sensitive_input_refused`), and parses typed `noul`/`choice`/`score` probabilities + confidence.
  - Google `ClaimReview` client (`lookupClaimReviews`): parses `claims:search` verdicts with publisher attribution and `AbortSignal.timeout`.
- [ ] **Step 2: Run `npx vitest run src/lib/news/decisionModel.test.ts`** to confirm RED.
- [ ] **Step 3: Implement `src/lib/news/decisionModel.ts`.**
- [ ] **Step 4: Re-run `npx vitest run src/lib/news/decisionModel.test.ts`** to confirm GREEN.

### Task 4: Cross-Story Pattern Graph, Verbose Unbiased Analysis & Opposite-View Solution Correlator

**Files:**
- Create: `src/lib/news/patterns.ts`
- Create: `src/lib/news/analysis.ts`
- Create: `src/lib/news/solutions.ts`
- Test: `src/lib/news/intelligence.test.ts`

- [ ] **Step 1: Write failing tests in `src/lib/news/intelligence.test.ts`** asserting:
  - `buildStoryClustersAndPatterns` clusters multi-source stories on the same event, flags `isCrossSpectrumConvergence` when distinct lenses (e.g. `left_independent` + `right_independent` + `multipolar_global` Firstpost) report on the event, discovers non-obvious structural bridges across clusters, and matches related UTP `StoredBill` items.
  - `generateVerboseDossier` outputs an inline-cited `executiveSummary`, `keyPoints`, `primaryEvidenceLedger`, and `keyTakeaways` with `neutralityAudit.loadedTermCount === 0`.
  - `correlateOppositeViews` extracts verified facts from contrasting lenses, computes `correlatedSharedFacts`, generates `candidateSolutions` with `/propose` prefill links, and honestly reports single-lens status instead of inventing fake opposing quotes when a cluster has only one lens.
- [ ] **Step 2: Run `npx vitest run src/lib/news/intelligence.test.ts`** to confirm RED.
- [ ] **Step 3: Implement `patterns.ts`, `analysis.ts`, and `solutions.ts`.**
- [ ] **Step 4: Re-run `npx vitest run src/lib/news/intelligence.test.ts`** to confirm GREEN.

### Task 5: Syndication Engine, RSS/JSON Feeds, Editorial API Routes & Human-Gated Postiz Draft Hook

**Files:**
- Create: `src/lib/news/syndication.ts`
- Create: `src/lib/news/editorialStore.ts`
- Create: `src/app/api/news/research/route.ts`
- Create: `src/app/api/news/editorial/route.ts`
- Create: `src/app/api/news/editorial/syndicate/route.ts`
- Create: `src/app/news/feed.xml/route.ts`
- Create: `src/app/news/feed.json/route.ts`
- Test: `src/lib/news/syndication.test.ts`
- Test: `src/app/api/news/editorial/route.test.ts`

- [ ] **Step 1: Write failing tests (`syndication.test.ts` & `editorial/route.test.ts`)** covering:
  - RSS 2.0 XML (`/news/feed.xml`), JSON Feed 1.1 (`/news/feed.json`), Schema.org `NewsArticle` + `ClaimReview` JSON-LD, Substack/Ghost HTML export, Medium Markdown export, and Independent Press Pitch Packet generation (serving ONLY `status === 'published'` human-approved articles).
  - `GET/POST /api/news/editorial` moderator auth gate (`requireUser` + RPC `42501` -> `403`), research dossier queuing, and human article finalization.
  - `POST /api/news/editorial/syndicate`: rejects non-moderators, rejects unpublished drafts, and forces `"type": "draft"` on Postiz `POST /public/v1/posts` (never `"now"` or `"schedule"`).
- [ ] **Step 2: Run Vitest on those two suites to confirm RED.**
- [ ] **Step 3: Implement `syndication.ts`, `editorialStore.ts`, and the API/feed routes.**
- [ ] **Step 4: Re-run Vitest to confirm GREEN.**

### Task 6: Multipolar Wire UI (`/news`), Human Editorial Desk (`/news/desk`) & Public Article Page (`/news/articles/[slug]`)

**Files:**
- Modify: `src/app/news/page.tsx`
- Modify: `src/app/news/NewsFeedClient.tsx`
- Modify: `src/app/news/news.module.css`
- Modify: `src/app/news/page.test.tsx`
- Create: `src/app/news/desk/page.tsx`
- Create: `src/app/news/desk/page.test.tsx`
- Create: `src/app/news/articles/[slug]/page.tsx`
- Create: `src/app/news/articles/[slug]/page.test.tsx`

- [ ] **Step 1: Write failing component tests (`news/page.test.tsx`, `news/desk/page.test.tsx`, `news/articles/[slug]/page.test.tsx`)** covering:
  - `/news`: Spectrum Balance & Fact-Gate Strip, Pure-Independent default (hiding `public_state_funded` until toggled), YouTube video journalism filter/badges (Firstpost, Breaking Points, UnHerd, etc.), Cross-Story Pattern Clusters with expandable Verbose Analysis + Opposite-View Fact Matrix + Correlated Solutions, and Published Human-Edited Articles rail.
  - `/news/desk`: Moderator gate (`signin` / `denied` / `ready`), queueing AutoResearch dossiers, editing/writing final article prose, publishing through the Human Gate, copying Substack/Press packets, and triggering Postiz Draft.
  - `/news/articles/[slug]`: Renders human-published article with `NewsArticle` JSON-LD, cited multi-side sources, opposite-view fact correlation, CC-BY-4.0 republication drawer, and `404` if unpublished.
- [ ] **Step 2: Run Vitest on UI test files to confirm RED.**
- [ ] **Step 3: Implement UI pages using strictly `DESIGN.md` civic glass-teal CSS variables (zero hardcoded hex).**
- [ ] **Step 4: Re-run Vitest to confirm GREEN.**

### Task 7: Full Verification Gate, Playwright Browser Proof & PR

- [ ] **Step 1: Run `npm run check:standards` and `npm run ci:fast`** (lint, typecheck, all Vitest web suites, Hardhat contract suites) + `npm run test:db` if local Postgres is available.
- [ ] **Step 2: Build production Next.js bundle (`npm run build`) and run headless Playwright E2E verification on `:3011`** across `/news`, `/news/desk`, `/news/feed.xml`, `/news/feed.json` with 0 console/page errors.
- [ ] **Step 3: Commit cleanly, push `antigravity/UTP-2-independent-news-intelligence`, open GitHub PR, and log receipt in Paperclip `UTP-2`.**
