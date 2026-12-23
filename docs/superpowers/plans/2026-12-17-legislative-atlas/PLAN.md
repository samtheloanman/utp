# UTP | Active legislation and source coverage
17 December 2026 · Proposed US implementation · Read alongside PROMPT.md

## 1. Define what the public can rely on

A resident should be able to select a city and county, see pending decisions at each applicable level, inspect the version under consideration, find the next public meeting and follow every material claim to its source. Someone without a location can browse nationwide or choose any jurisdiction. Keep a nationwide view across levels separate from the federal filter.

The first release should prove three journeys end to end.

* “What housing measures are open near me?” Show city and county separately, then relevant state and federal measures. Label applicability when a rule covers only unincorporated areas. A ZIP code alone cannot establish legal boundaries.
* “What changed in this bill?” Compare two identified text versions, cite both sections and separate proposed changes from law currently in force.
* “What is up for a vote this week?” Require an explicit scheduled vote. Distinguish hearings, agenda listings and comment deadlines. Link the latest agenda and show local time, time zone and last check.

## 2. Establish the baseline before expanding

Inspected GitHub master 1caf074. src/lib/civic contains Congress.gov, California Open States and Legistar adapters. The 33 configured Legistar clients are a retest queue. src/app/api/ingest/route.ts fans out a limited recent fetch across local clients. src/app/coverage/page.tsx reads configuration. The existing ingest upserts by source_id and external_id. The registry migration specifies that bill_versions.record_hash tracks a fetched record state. It does not identify a legislative text edition.

Before coding, compare master, deployed revision, cron receipts and read-only database counts by source. Inspect jurisdictions, data_sources, bills, bill_versions, ingest_failures, actions and voting references. Report the last successful complete sync and a sample public link for each source. Unknown production state stays unknown. Preserve bill UUIDs, public routes and votes. Test changes on a fixture database first.

## 3. Build the denominator

Use the [Census vintage tables](https://www.census.gov/programs-surveys/popest/data/tables.All.html). Freeze the latest common city and county vintage, file URLs, retrieval dates, checksums, table names, population field and sorting procedure. Start with Vintage 2025 if still the latest common release. Rank by resident population descending, then GEOID. Retain raw names and leading zeros.

| Cohort | Include | Completion measure |
|---|---|---|
| Federal | Congress, both chambers, current Congress and pending transitions | Bill types, actions, text editions, calendar coverage |
| State | All 50 states and DC, including special and overlapping sessions | Each body and session checked against its own legislature |
| Local priority | Top 50 incorporated places, every county or equivalent strictly above 1,000,000, plus top 50 counties to preserve earlier scope | Each roster row mapped to a body or explained exception |
| California | All 58 counties and incorporated cities over 100,000 | Separate flags for each overlapping cohort |
| Expansion | Territories, next 50 cities, remaining counties, school and special districts | Separate lists with explicit eligibility rules |

Preserve every cohort membership. Document treatment of consolidated balances, independent cities and statistical equivalents. Include separately justified exceptions such as Honolulu. Verify division IDs against the [OCD division repository](https://github.com/opencivicdata/ocd-division-ids), with revision and matched row. Never derive IDs from spelling. Map areas to bodies with effective dates, including multiple counties per city and shared councils. Verify authority from government pages. A city inside a county may have two independent legislative streams.

Report numerator and denominator by cohort, body and capability. Never add overlapping populations. Calculate incremental residents only with compatible nonoverlapping geographic units, a documented crosswalk and year. Otherwise give city and county totals separately and mark unique reach unknown. Distinguish population served by a government from residents affected by a measure.

## 4. Source acquisition map

These are research starting points and documented routes. Each deployment needs its own recorded probe. Templates are not successful test results.

| Source | Machine access to investigate | Human evidence and role |
|---|---|---|
| [Congress.gov](https://api.congress.gov/) | GET https://api.congress.gov/v3/bill/{congress} and /bill/{congress}/{billType}/{billNumber} with /actions, /text, /amendments, /committees, /subjects, /summaries and /relatedbills. Use documented key handling. | Follow returned Congress.gov bill and text links. Check [change notices](https://github.com/LibraryOfCongress/api.congress.gov). Check chamber calendars separately. |
| [GovInfo](https://www.govinfo.gov/developers) | [BILLSTATUS](https://www.govinfo.gov/bulkdata/BILLSTATUS/) for status backfill and [BILLS](https://www.govinfo.gov/bulkdata/BILLS/) for text packages. Enumerate available editions and formats. | Preserve package identifiers and package detail links. Reconcile with Congress by Congress number, type, number and edition. |
| [Open States](https://docs.openstates.org/api-v3/) | GET https://v3.openstates.org/bills with jurisdiction and pagination, then documented bill detail. Verify available actions, votes, versions, sources and session filters. | Use as a common discovery layer. Capture originating legislature links. Compare against official rosters per state. |
| [California Legislative Information](https://leginfo.legislature.ca.gov/) | Follow Downloadable Database, inspect archive and incremental options, record actual file URLs and schema. | Verify bill history, text and votes on bill pages. Repeat the official-source audit independently for each state. |
| [Legistar](https://webapi.legistar.com/Home/Examples) | https://webapi.legistar.com/v1/{client}/matters, /matters/{id}/histories, /events and /events/{id}/eventitems. Discover vote and attachment paths from documentation and responses. | Confirm tenant from clerk links and matching docket numbers. Follow the matter, agenda, minutes and attachments independently. |
| Other local systems | Search PrimeGov, CivicClerk, CivicPlus, IQM2, BoardDocs, eScribe, Municode, OnBase, Socrata, ArcGIS, custom portals, feeds and agenda PDFs. | Begin at the official clerk. Separate platform, publisher and delivery format. Verify whether an agenda actually exposes legislative matters. |
| Adjacent records | Examine [Federal Register](https://www.federalregister.gov/developers/documentation/api/v1), agency dockets and election offices separately. | Rules, ballot measures and executive actions need distinct feeds and lifecycle rules. Keep them outside legislative counts. |

For every body, trace official home → clerk or chamber → search/list → detail → primary document. Record stable human links even when bulk data is available. Prefer bulk for history, incremental APIs or feeds for changes, official HTML or text PDFs for gaps, OCR for scans. If reuse or automated access is unresolved, publish a verified link and permitted metadata only. Do not embed restricted content. Never bypass authentication, challenges or rate controls.

## 5. Store evidence at the right level

Use additive migrations. Confirm actual column names before writing DDL. Reuse existing entities. Model a publisher with many endpoints and an endpoint serving many bodies.

| Proposed relation | Required information and identity |
|---|---|
| geography, body, body_area, session | GEOID, OCD ID and evidence, level, body ID, authority URL, timezone, boundaries, official session ID, start/end, carryover rule and citation |
| data_sources, source_endpoints, endpoint_scope | Existing source ID, owner, provider, capability, method, redacted template, portal URL, auth class, pagination, cursor, format, terms URL, permitted uses, polling limit, covered body/session/date range |
| endpoint_checks, sync_runs | Immutable attempt time, HTTP result or transport error, final URL, record count, schema and identity tests, newest activity, watermark, completeness, failure class, sample evidence and next retry |
| measures, measure_sources | Canonical ID, jurisdiction, session, chamber where needed, instrument type, official number, aliases and existing bill UUIDs. Unique source plus external ID. Never merge on title alone. |
| actions, events, event_items, votes | Source event ID, action verbatim, mapped stage, actor, timestamp precision, location, agenda version, cancellation, vote outcome and link to each related item |
| documents, editions, passages | Source URL, official edition code, content digest, media type, publication and retrieval dates, supersession, storage permission, language, page, section, offsets, extraction quality, embedding model and revision |
| issue_links, review_queue | Topic, relationship, confidence, supporting excerpt, reviewer, correction history and reason. Keep companion bills distinct. |

Keep raw observations append-only where permitted. Track effective time separately from observation time. Keep private logs and credentials outside public views. Publish safe provenance, coverage and last-success metadata. A new source for the same bill creates a crosswalk. Never silently pool votes on separate UTP ballots.

## 6. Decide what qualifies as active

Implement a versioned mapping per jurisdiction and instrument. Preserve the original status and evidence. Use current session rules and official dispositions. A recently edited record can describe a long-dead measure.

| Evidence | Public treatment |
|---|---|
| Introduced, referred, in committee, pending floor or second chamber with valid session | Active, with exact stage |
| Passed legislature and awaiting executive action | Awaiting decision, separate from open legislative debate |
| Vetoed with confirmed pending override or valid reconsideration | Show the specific pending procedure |
| Enacted, finally defeated, withdrawn, expired or veto sustained | Archive with disposition and effective date when known |
| Session ended with documented carryover | Link successor session and keep pending only when confirmed |
| Ambiguous status, conflicting primary evidence or unknown carryover | Needs verification, excluded from confirmed active totals |
| Meeting item without a qualifying ordinance, resolution or legislative motion | Agenda only. Exclude minutes approvals, recognitions and routine purchases from default legislative results. |

A canceled hearing removes the upcoming event, not the underlying bill. A stale feed preserves last-known records with a warning. Suppress unverified imminent claims. Never infer defeat from disappearance. Keep confirmed-active, last-known and unknown counts separate.

## 7. Ingest completely and recover safely

1. Inventory current-session IDs across all pages before ranking. Include pending earlier-session carryovers. Record official totals or an independent roster comparison. If only recent results are accessible, label partial.
2. Backfill metadata first. Fetch detailed histories and current text next, then prior editions and attachments. Persist page checkpoints only after durable writes. Use deterministic ordering with a unique tie breaker, overlap windows and idempotent replay.
3. Replace unbounded fan-out with per-host queues. Start with one concurrent request per host and obey stricter publisher limits. Honor Retry-After, back off with jitter, quarantine schema changes and distinguish timeouts from HTTP errors.
4. Proposed starting cadence where permitted: hourly changes for active sessions, more frequent calendar checks near scheduled events, nightly roster reconciliation and weekly full capability probes. Measure actual publisher lag before promising freshness.
5. Compare source modification, legislative action, successful retrieval and complete synchronization timestamps separately. A 90-day gap prompts review of calendars and session activity. An empty valid feed can be healthy.
6. Retain last good data on failure. Test a busy interval larger than one page, equal timestamps, amended text at an unchanged URL, source migration, canceled meeting, late corrections and partial writes. A replay must add zero duplicate measures or editions.


## 8. Retrieval-augmented generation (RAG)

Use structured queries to select the correct government, session, bill, stage, date and edition. Use document retrieval to explain the text. Never let semantic similarity determine legal status. For exact bill identifiers resolve aliases first. Ask for jurisdiction or show candidates if multiple sessions match.

Store a hierarchy from measure to edition to chapter, section, subsection and passage. Keep definitions, exceptions, tables and cross-references linked. Start at 350–700 tokens per passage, split at subsection boundaries and retain parent headings. Preserve page anchors, original-language text and extraction confidence. Quarantine poor OCR. Reindex changed editions only. For a historical query restrict both effective date and edition availability. For a comparison explicitly allow both named editions.

Start with PostgreSQL full-text search and exact identifiers. Test [Supabase hybrid search](https://supabase.com/docs/guides/ai/hybrid-search) using pgvector and reciprocal rank fusion on the same authorized corpus. Restrict every retrieval branch by scope and access before ranking. Deduplicate syndicated copies by original document. Retrieve neighboring clauses for exclusions. Record each answer’s evidence IDs and model revision. Model the catalog using [DCAT](https://www.w3.org/TR/vocab-dcat-3/) and transformations using [PROV](https://www.w3.org/TR/prov-o/) where useful. No separate graph database is required for the pilot.

Every factual sentence needs an accessible citation with publisher, bill number, edition, section or page and URL. Distinguish official summaries, UTP interpretation and quoted text. When only a link exists, provide verified metadata and direct readers to the original. Suppress unsupported summaries. On correction or withdrawal invalidate dependent answers and cached passages.

## 9. Public listing and ranking

Provide Federal, State, County and City filters with a combined Local tab. Add topic, stage, upcoming decision, date range, session and source availability. Display jurisdiction, measure number, plain title, current stage, last official action, next confirmed event, source, last checked and original text. Keep a permanent canonical detail URL. Use a compact text layout when art is unavailable.

Offer separate sorts for upcoming decisions, newest actions and relevance. A quiet local hearing should remain discoverable even without a trend signal. Put prediction markets, news and search activity in a separate attention panel with timestamp, signal definition and matching rationale. Require a specific entity or measure match before attaching a trend to a bill. Never translate trading volume into constituent support. A topic without a matching bill can stand alone. Keep UTP opinion ballots distinct from legislative roll calls.

## 10. Evaluation, release order and rollback

Proposed targets, not measured results. Prepare 200 human-reviewed questions, 50 per level, grouped by measure family into 120 development and 80 hidden test questions. Include reused bill numbers, amendments, canceled meetings, restricted documents, unanswerable questions, cross-county places and contradictory sources. Freeze expected IDs, supporting passage, acceptable answers, date and abstention labels. Use two reviewers for disputed labels.

Proposed evaluator command after implementation

    node scripts/civic/evaluate.mjs --split dev --config research/retrieval.json

Return JSON with pass, score, per-level results, latency, cost and failure IDs. Score is macro-average Recall@5 across levels for answerable queries, target ≥0.90. Require ≥0.85 per level, 100% correct resolution for unambiguous exact IDs, zero wrong-jurisdiction or superseded-current citations, ≥95% supported factual claims and ≥95% correct abstention on negative cases. Report numerators, denominators and small samples. Review actual claim support manually. A URL alone does not prove support.

Only research/retrieval.json may vary. Test keyword weights, fusion, candidate depth and neighbor expansion. After three misses change parameter family, after five reassess the approach. Stop at target plus guardrails or budget exhaustion. Log iteration, hypothesis, score, regression and decision in autoresearch-results.tsv. Evaluate the selected configuration once against the holdout. Preserve the baseline if no candidate passes.

| Delivery | Acceptance evidence |
|---|---|
| 1. Inventory and registry | Reproducible roster, every target accounted for, all unknowns visible, endpoint checks and stable crosswalks |
| 2. Pilot | Federal, California, LA County and one independently verified city. Trace a real measure per level from official list to UTP display. Demonstrate a link-only case. |
| 3. Reliable sync | Complete current-session reconciliation, interrupted-run recovery, duplicate-free replay, preserved votes and correction handling |
| 4. Public browse | Verified filters, accessible source links, timezone tests, stale labels and agenda exclusions. Ship independently of AI summaries. |
| 5. Evidence search | Frozen evaluation, reviewed citations, edition comparison, access restrictions and abstention tests |
| 6. Scale | Expand state coverage and local platforms in measured batches. Rank by net new bodies, reliable text and calendar access, permitted reuse, resident reach and maintenance cost. |

For each batch report documents per day, storage growth, requests per host, extraction failures, retrieval latency and cost per thousand documents. Alert on missing pages, schema drift, unexpected zero records, overdue syncs and disagreement with official counts. Disable a failing adapter independently, retain previous records with timestamps, revert reads to the last verified index and leave existing bill IDs intact. No destructive rollback is necessary for additive pilot tables.

