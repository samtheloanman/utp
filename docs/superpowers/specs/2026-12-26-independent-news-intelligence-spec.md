# Independent News Intelligence, Fact Decision Layer, Cross-Story Synthesis & Human Editorial Gate — AutoResearch & Design Spec

Date: 2026-12-26 · Paperclip: `UTP-2` · Branch: `antigravity/UTP-2-independent-news-intelligence` · Base: `origin/master` @ `e4935eb`

## 1. Objective

Deliver an end-to-end, non-mainstream-media (non-MSM) news intelligence, multi-perspective synthesis, human-gated editorial desk, and open syndication pipeline for Uniting the People (UTP):

1. **Consolidated Independent & YouTube Source Registry + Initial AutoResearch:** Expand `src/lib/news/sources.ts` to **35 live HTTP-200 verified** RSS/Atom/YouTube feeds outside US corporate mainstream media, spanning independent investigative newsrooms, YouTube video journalism (including **Firstpost** `@Firstpost`, **Breaking Points**, **UnHerd**, **ReasonTV**, **CaspianReport**, **WION**), left-independent, right-independent, libertarian, heterodox, and global multipolar desks. Re-classify the 4 public/state-funded broadcasters (`NPR`, `Al Jazeera`, `Deutsche Welle`, `France 24`) under `fundingModel: 'public_state_funded'` (excluded from the default **Pure Independent** view, opt-in via UI toggle).
2. **Fact-First Decision Model (`src/lib/news/decisionModel.ts`):** Separate **Verifiable Fact Reliability** (primary decision gate — zero speculation) from **Documented Editorial Lens** (transparent framing disclosure grounded strictly in published editorial charter/ownership). Supports pluggable open/cloud decision transports:
   - **Jev (`~typesafe/jev-latest`)** via OpenRouter Decisions (`POST https://openrouter.ai/api/alpha/decisions` using `JEV_OPENROUTER_API_KEY`) and **Kev (`jaredpalmer/kev`, Apache-2.0)** wire-compatible `/v1/systemone` (`KEV_BASE_URL`), using typed `noul`, `choice` (always including `'unverified_abstain'` per calibration audit), and `score` primitives + sensitive-PII preflight guard.
   - **Google Fact Check Tools (`ClaimReview` API)** lookup (`GOOGLE_FACTCHECK_API_KEY` when configured) for historical claim ground-truth anchors.
   - **Deterministic MCDA + Bayesian/Kelly Expected Value (`KEV`) Evidence Engine** (always executes zero-key in CI/dev/offline): scores verifiable primary-document citations (`.gov`, court dockets, bill numbers, datasets, DOIs), ownership/funding disclosure, published correction policy, and absence of loaded speculative rhetoric.
3. **Non-Obvious Pattern & Cross-Story / Legislative Relationship Discovery (`src/lib/news/patterns.ts`):** Structural entity & mechanism graph across stories and stored UTP `bills` — surfaces latent second-order connections (shared agencies, fiscal/supply-chain bottlenecks, statutory references) and flags **Cross-Spectrum Convergence** when opposing or geographically distinct independent outlets report different facets of the same underlying structural event.
4. **Verbose, Strictly Unbiased Research Dossiers (`src/lib/news/analysis.ts`):** Produces spin-stripped, inline-cited research briefs per story cluster: Plain-Fact Executive Summary, Verifiable Key Points, Primary Document & Source Ledger, and Actionable Civic Takeaways, guarded by a loaded-adjective detector (`loadedTermCount === 0`) and mandatory source attribution on every point.
5. **Opposite-View Fact Review & Solution Correlator (`src/lib/news/solutions.ts`):** Pairs distinct editorial lenses on the same cluster (e.g., `left_independent` vs `right_independent` / `libertarian` / `multipolar_global`), extracts verifiable empirical facts cited by each side (stripping opinion), computes **Correlated Shared Facts**, and synthesizes **Evidence-Backed Candidate Civic Solutions** ready to propose as a UTP ballot.
6. **Outbound Syndication & Human-Gated Postiz Draft Hook (`src/lib/news/syndication.ts`, `/news/feed.xml`, `/news/feed.json`, `/news/articles/[slug]`, `/api/news/editorial/syndicate`):**
   - Canonical public article pages (`/news/articles/[slug]`) with Schema.org `NewsArticle` + `ClaimReview` JSON-LD and **CC-BY-4.0 Free Republication** notice for independent outlets.
   - Full-text RSS 2.0 (`/news/feed.xml`) and JSON Feed 1.1 (`/news/feed.json`) serving strictly human-published articles.
   - Copy-ready **Substack / Ghost HTML**, **Medium / Canonical Markdown**, and **Independent Newsroom Press Pitch Packet** generator.
   - Moderator-only `POST /api/news/editorial/syndicate` pushing `"type": "draft"` to Postiz (`POST $POSTIZ_API_URL/public/v1/posts`, `Authorization: $POSTIZ_API_KEY`) — **never** `"now"` or unapproved automated outward posting.
7. **Database-Enforced Human Editorial Gate (`supabase/migrations/20261226000000_independent_news_editorial_gate.sql`, `/news/desk`, `/api/news/editorial`):**
   - Additive Postgres tables (`news_source_audits`, `news_research_dossiers`, `news_editorial_articles`, `news_syndication_logs`) with RLS enabled and `REVOKE INSERT, UPDATE, DELETE, TRUNCATE FROM anon, authenticated`.
   - Every AutoResearch run logs into `news_research_dossiers` (`status = 'pending_review'`).
   - `news_editorial_articles` enforces a hard Postgres `CHECK` constraint: `status <> 'published' OR (human_editor_id IS NOT NULL AND approved_at IS NOT NULL AND char_length(btrim(final_body)) >= 120)`. All writes go through `SECURITY DEFINER` RPCs gated on `public.is_moderator()`.

---

## 2. Initial Source AutoResearch Receipt (Live Probe 2026-12-26)

Every feed below was probed live with `User-Agent: UnitingThePeople/1.0 (+https://unitingthepeople.org)` and verified `HTTP 200` returning valid RSS 2.0, RDF, or Atom/YouTube XML entries. Candidates returning `HTTP 403` (`mises.org`), `HTTP 404` (`quillette.com`, `occrp.org`, `thespectator.com`), or empty `30KB` headers (`cato.org/rss/blog`) were excluded from active polling.

| ID | Outlet / Channel | Format | Documented Editorial Lens | Funding Model | Region | Verified Feed URL |
|---|---|---|---|---|---|---|
| `firstpost-yt` | Firstpost (`@Firstpost`) | YouTube Atom | `multipolar_global` | `independent_media` | India / Global | `https://www.youtube.com/feeds/videos.xml?channel_id=UCz8QaiQxApLq8sLNcszYyJw` |
| `breaking-points-yt` | Breaking Points | YouTube Atom | `cross_partisan_populist` | `subscriber_independent` | US / Global | `https://www.youtube.com/feeds/videos.xml?channel_id=UCDRIjKy6eZOvKtOELtTdeUA` |
| `unherd-yt` | UnHerd | YouTube Atom | `heterodox_independent` | `independent_media` | UK / Global | `https://www.youtube.com/feeds/videos.xml?channel_id=UCMxiv15iK_MFayY_3fU9loQ` |
| `reasontv-yt` | ReasonTV | YouTube Atom | `libertarian` | `nonprofit_independent` | US | `https://www.youtube.com/feeds/videos.xml?channel_id=UC0uVZd8N7FfIZnPu0y7o95A` |
| `caspianreport-yt` | CaspianReport | YouTube Atom | `non_aligned` | `creator_independent` | Global | `https://www.youtube.com/feeds/videos.xml?channel_id=UCwnKziETDbHJtx78nIkfYug` |
| `wion-yt` | WION (World Is One News) | YouTube Atom | `multipolar_global` | `independent_media` | India / Global | `https://www.youtube.com/feeds/videos.xml?channel_id=UC_gUM8rL-Lrg6O3adPW9K1g` |
| `propublica` | ProPublica | RSS | `center_investigative` | `nonprofit_independent` | US | `https://www.propublica.org/feeds/propublica/main` |
| `icij` | ICIJ | RSS | `center_investigative` | `nonprofit_independent` | Global | `https://www.icij.org/feed/` |
| `bellingcat` | Bellingcat | RSS | `center_investigative` | `nonprofit_independent` | Global | `https://www.bellingcat.com/feed/` |
| `marshall-project` | The Marshall Project | RSS | `center_investigative` | `nonprofit_independent` | US | `https://www.themarshallproject.org/rss/recent` |
| `realclearinvestigations` | RealClearInvestigations | RSS | `right_independent` | `nonprofit_independent` | US | `https://www.realclearinvestigations.com/index.xml` |
| `inside-climate-news` | Inside Climate News | RSS | `center_investigative` | `nonprofit_independent` | US | `https://insideclimatenews.org/feed/` |
| `dropsite-news` | Drop Site News | RSS | `left_independent` | `subscriber_independent` | US / Global | `https://www.dropsitenews.com/feed` |
| `the-lever` | The Lever | RSS | `left_independent` | `subscriber_independent` | US | `https://www.levernews.com/rss/` |
| `the-free-press` | The Free Press | RSS | `right_independent` | `subscriber_independent` | US / Global | `https://www.thefp.com/feed` |
| `american-conservative` | The American Conservative | RSS | `right_independent` | `nonprofit_independent` | US | `https://www.theamericanconservative.com/feed/` |
| `city-journal` | City Journal | RSS | `right_independent` | `nonprofit_independent` | US | `https://www.city-journal.org/rss.xml` |
| `reason` | Reason | RSS | `libertarian` | `nonprofit_independent` | US | `https://reason.com/feed/` |
| `the-federalist` | The Federalist | RSS | `right_independent` | `independent_media` | US | `https://thefederalist.com/feed/` |
| `compact-mag` | Compact Magazine | RSS | `cross_partisan_populist` | `subscriber_independent` | US / Global | `https://www.compactmag.com/rss/` |
| `racket-news` | Racket News | RSS | `heterodox_independent` | `subscriber_independent` | US | `https://www.racket.news/feed` |
| `jacobin` | Jacobin | RSS | `left_independent` | `subscriber_independent` | US / Global | `https://jacobin.com/feed/` |
| `american-prospect` | The American Prospect | RSS | `left_independent` | `nonprofit_independent` | US | `https://prospect.org/feed/` |
| `truthout` | Truthout | RSS | `left_independent` | `nonprofit_independent` | US | `https://truthout.org/latest/feed/` |
| `the-intercept` | The Intercept | RSS | `left_independent` | `nonprofit_independent` | US | `https://theintercept.com/feed/?rss` |
| `naked-capitalism` | Naked Capitalism | RSS | `left_independent` | `subscriber_independent` | US / Global | `https://www.nakedcapitalism.com/feed` |
| `matt-stoller-big` | BIG by Matt Stoller | RSS | `cross_partisan_populist` | `subscriber_independent` | US | `https://www.thebignewsletter.com/feed` |
| `pluralistic` | Pluralistic (Cory Doctorow) | RSS | `left_independent` | `creator_independent` | US / Global | `https://pluralistic.net/feed/` |
| `responsible-statecraft` | Responsible Statecraft | RSS | `non_aligned` | `nonprofit_independent` | US / Global | `https://responsiblestatecraft.org/feed/` |
| `antiwar-original` | Antiwar.com Original | RSS | `libertarian` | `nonprofit_independent` | US / Global | `https://original.antiwar.com/feed/` |
| `consortium-news` | Consortium News | RSS | `left_independent` | `nonprofit_independent` | US / Global | `https://consortiumnews.com/feed/` |
| `rest-of-world` | Rest of World | RSS | `non_aligned` | `nonprofit_independent` | Global | `https://restofworld.org/feed/latest/` |
| `christian-science-monitor` | Christian Science Monitor | RSS | `non_aligned` | `nonprofit_independent` | US / Global | `https://rss.csmonitor.com/feeds/all` |
| `opendemocracy` | openDemocracy | RSS | `left_independent` | `nonprofit_independent` | Global | `https://www.opendemocracy.net/en/rss.xml` |
| `allafrica` | AllAfrica | RDF | `multipolar_global` | `independent_media` | Africa | `https://allafrica.com/tools/headlines/rdf/latest/headlines.rdf` |
| `npr` | NPR *(opt-in toggle)* | RSS | `center_investigative` | `public_state_funded` | US | `https://feeds.npr.org/1001/rss.xml` |
| `al-jazeera` | Al Jazeera *(opt-in toggle)* | RSS | `multipolar_global` | `public_state_funded` | Global | `https://www.aljazeera.com/xml/rss/all.xml` |
| `deutsche-welle` | Deutsche Welle *(opt-in toggle)* | RDF | `multipolar_global` | `public_state_funded` | EU / Global | `https://rss.dw.com/rdf/rss-en-all` |
| `france-24` | France 24 *(opt-in toggle)* | RSS | `multipolar_global` | `public_state_funded` | EU / Global | `https://www.france24.com/en/rss` |

---

## 3. Decision-Model Rubric (Zero Speculation, Fact Gate Primary)

### 3.1 Two-Axis Output Contract
Every evaluated source and story item receives an immutable `SourceDecisionEvaluation`:
1. **Primary Gate — `factTier` (`verified_primary` | `fact_grounded` | `mixed_verify` | `unverified_abstain`) & `factScore` (0–100) + `kellyExpectedValue` (`[-1, 1]`):**
   - Computed from observable, deterministic evidence signals first:
     - `hasPrimaryDocCitations`: links or references to statutes/bills (`H.R.`, `S.`, `AB-`, `SB-`, roll calls), `.gov`/court/FOIA records, named official reports, or DOI/datasets (`+30`).
     - `hasPublishedCorrectionPolicy`: documented public correction/accountability standard in source charter (`+20`).
     - `hasOwnershipTransparency`: explicit donor/subscriber/ownership disclosure (`+20`).
     - `factualDensityVsRhetoric`: quantitative/named-entity density minus sensationalist/speculative markers (`rumored`, `sources say without attribution`, ALL-CAPS clickbait, loaded ad-hominem adjectives) (`0..30`).
   - **Kelly Expected Value (`KEV`):** `kev = p_verifiable - ((1 - p_verifiable) / odds_penalty)` with asymmetric false-positive penalty (`odds_penalty = 0.5`, penalizing unverified claims 2:1). Items with `kev <= 0` or `confidence < 0.35` automatically route to `'unverified_abstain'` / `HUMAN_REVIEW` — never guessed.
   - **Optional Live Jev / Kev / Google ClaimReview Upgrade:**
     - `evaluateWithJevOrKev()` sends typed `noul` (`cites_verifiable_evidence`), `choice` (`evidence_class`, including mandatory `unverified_abstain` option), and `score` (`factual_rigor` anchors) to `JEV_DECISIONS_URL` (`https://openrouter.ai/api/alpha/decisions` with `JEV_OPENROUTER_API_KEY` or local `KEV_BASE_URL/v1/systemone`), refusing any input matching SSN/card/API-key regexes before network.
     - `lookupGoogleClaimReview()` queries `https://factchecktools.googleapis.com/v1alpha1/claims:search` when `GOOGLE_FACTCHECK_API_KEY` is set, attaching published `ClaimReview` ratings verbatim with publisher attribution.
2. **Secondary Disclosure — `editorialLens`:**
   - Strictly descriptive perspective tag derived from each outlet's self-published charter/mission statement (`charterUrl` + `charterSummary` stored in `sources.ts`), never inferred from headline sentiment or speculation:
     - `left_independent` | `center_investigative` | `right_independent` | `libertarian` | `cross_partisan_populist` | `heterodox_independent` | `multipolar_global` | `non_aligned`.

---

## 4. Non-Obvious Pattern Synthesis, Verbose Analysis & Opposite-View Solutions

- **Pattern Graph (`src/lib/news/patterns.ts`):**
  - Extracts normalized structural tokens, civic domain mechanisms (e.g., *antitrust/monopoly*, *defense appropriations*, *grid/energy permitting*, *central-bank liquidity*, *AI export/compute licensing*, *trade tariffs*, *housing/zoning*, *civil liberties/surveillance*), and statutory bill references.
  - Groups stories into **Multi-Source Story Clusters** and discovers **Latent Cross-Cluster Bridges** (two stories in different regions/beats sharing structural mechanisms + rare named entities) and **Related UTP Bills** (`StoredBill` match).
  - Computes `spectrumBreadth` (number of distinct `editorialLens` families covering the cluster) and flags `isCrossSpectrumConvergence = true` when >= 2 opposing or global/domestic lenses converge on the same event.
- **Verbose Unbiased Analysis (`src/lib/news/analysis.ts`):**
  - Generates structured `VerboseClusterDossier`:
    - `executiveSummary`: multi-sentence neutral synthesis attributing every factual claim inline (`[Source Name, YYYY-MM-DD]`).
    - `keyPoints`: bulleted verifiable facts with source IDs & URLs.
    - `primaryEvidenceLedger`: extracted concrete figures, dates, agencies, and source links.
    - `keyTakeaways`: structural implications for residents and lawmakers without partisan prescriptions.
    - `neutralityAudit`: strips/flags loaded emotional adjectives and verifies 100% citation coverage.
- **Opposite-View Fact Review & Solution Correlator (`src/lib/news/solutions.ts`):**
  - Selects contrasting lenses within a cluster (or compares domestic vs `multipolar_global` reporting when all domestic sources share one lens; explicitly labels single-lens clusters `"Single-lens coverage — awaiting opposing verified source"` rather than fabricating a strawman!).
  - Produces:
    - `perspectiveAFacts` & `perspectiveBFacts` (verifiable facts reported by each lens, with source URLs).
    - `correlatedSharedFacts` (empirical overlap / complementary ground truths).
    - `candidateSolutions` (concrete, non-partisan policy/oversight mechanisms addressing the correlated facts, with a direct `/propose` prefill link).

---

## 5. Human Editorial Gate & Syndication Schema (`supabase/migrations/20261226000000_independent_news_editorial_gate.sql`)

All tables are **strictly additive**, enable Row-Level Security (`ALTER TABLE ... ENABLE ROW LEVEL SECURITY`), and revoke direct `INSERT, UPDATE, DELETE, TRUNCATE` from `anon, authenticated`:

1. `public.news_source_audits`: persisted AutoResearch & decision-model evaluations per source (`source_slug PRIMARY KEY`, `name`, `format`, `funding_model`, `editorial_lens`, `charter_citation`, `fact_score`, `fact_tier`, `kelly_ev`, `decision_transport`, `last_http_status`, `audited_at`). Public `SELECT`.
2. `public.news_research_dossiers`: logged AutoResearch runs (`id uuid PK`, `cluster_key UNIQUE`, `headline`, `executive_summary`, `key_points jsonb`, `takeaways jsonb`, `pattern_bridges jsonb`, `opposite_view_matrix jsonb`, `correlated_solutions jsonb`, `source_items jsonb`, `decision_audit jsonb`, `related_bill_ids uuid[]`, `status CHECK IN ('pending_review','in_editing','approved','rejected')`, `created_at`, `reviewed_by uuid`, `reviewed_at`). **Moderator-only read/write via `SECURITY DEFINER` RPCs (`public.is_moderator()`)** — raw unreviewed AI research is never exposed as a published UTP article.
3. `public.news_editorial_articles`: human-written/finalized articles (`id uuid PK`, `slug text UNIQUE`, `dossier_id uuid REFERENCES public.news_research_dossiers(id)`, `title`, `subtitle`, `final_summary`, `final_body`, `key_takeaways jsonb`, `opposite_view_summary jsonb`, `correlated_solutions jsonb`, `cited_sources jsonb`, `related_bill_ids uuid[]`, `status CHECK IN ('draft','published','archived')`, `human_editor_id uuid REFERENCES auth.users(id)`, `editor_notes text`, `approved_at timestamptz`, `published_at timestamptz`, `license text DEFAULT 'CC-BY-4.0'`, `CHECK (status <> 'published' OR (human_editor_id IS NOT NULL AND approved_at IS NOT NULL AND published_at IS NOT NULL AND char_length(btrim(final_body)) >= 120))`).
   - RLS `SELECT` policy for `anon, authenticated`: `status = 'published'` (plus `OR public.is_moderator()` for `authenticated`).
4. `public.news_syndication_logs`: audit log of outbound syndication exports & Postiz draft pushes (`id uuid PK`, `article_id uuid REFERENCES public.news_editorial_articles(id)`, `channel text`, `mode CHECK IN ('draft','feed_pull','packet_export')`, `external_draft_id text`, `triggered_by uuid NOT NULL REFERENCES auth.users(id)`, `created_at timestamptz`). Moderator-only via RPC.

---

## 6. Acceptance Criteria

1. `NEWS_SOURCES` contains 35 pure-independent/nonprofit RSS + YouTube feeds (including `firstpost-yt` `UCz8QaiQxApLq8sLNcszYyJw`) + 4 `public_state_funded` opt-in feeds; `parseFeedXml` parses RSS 2.0, RDF, and YouTube Atom (`<entry>`, `<yt:videoId>`, `<media:group><media:description>`).
2. `decisionModel.ts` evaluates sources & stories deterministically with zero speculation, enforces PII guard + mandatory `unverified_abstain` option on Jev/Kev payloads, and separates `factTier` from `editorialLens`.
3. `patterns.ts`, `analysis.ts`, and `solutions.ts` discover non-obvious cross-story/bill links, produce spin-free inline-cited verbose dossiers, and correlate opposing-lens facts into concrete solutions without fabricating fake opposing quotes when only one lens exists.
4. `npm run test:db` proves on disposable PostgreSQL 16 that:
   - `anon` and non-moderator `authenticated` users **cannot** read `news_research_dossiers` or unpublished `news_editorial_articles`, and **cannot** call moderator RPCs (`42501`).
   - Postgres rejects any attempt to set `status = 'published'` without `human_editor_id`, `approved_at`, and `>= 120` chars of human-finalized body.
   - Once a moderator finalizes and publishes via `finalize_editorial_article`, the article becomes publicly readable and appears in `/news/feed.xml`, `/news/feed.json`, and `/news/articles/[slug]`.
5. `POST /api/news/editorial/syndicate` refuses non-moderators (`401`/`403`), refuses unpublished drafts (`400`), and when creating a Postiz job sends strictly `"type": "draft"` (never `"now"`).
6. `npm run ci:fast`, `npm run check:standards`, and live Playwright browser verification on `/news`, `/news/desk`, `/news/articles/[slug]`, and `/news/feed.xml` all pass with 0 errors.
