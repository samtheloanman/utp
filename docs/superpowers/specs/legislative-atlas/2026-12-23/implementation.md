# UTP Legislative Atlas — Stage 3 Implementation Plan

> **Read-only research deliverable.** No application code, SQL migrations, or production jobs were altered during this census run (`e4935eb`, 2026-12-23). Every table/column reference below is verified against `supabase/migrations/`.

## 1. Baseline Inventory (Verified @ `e4935eb`)

- **Existing tables to preserve intact (never mutate `bills.id` UUIDs or `civic_proposals` / `vote_events` links):**
  - `public.jurisdictions`: `id, name, type, country, code (UNIQUE), metadata, ocd_id (UNIQUE), country_code, level, parent_id`.
  - `public.data_sources`: `id, slug (UNIQUE), name, type, category, base_url, docs_url, license, attribution_required, rate_limit_per_hour, auth_required, is_active, jurisdiction_id, adapter_status, last_attempt_at, last_successful_fetch, last_error, health_score`.
  - `public.bills`: `id, jurisdiction_id, source_id, external_id, bill_number, title, source_title, summary_official, summary_ai, summary_confidence, status, introduced_date, last_action_date, last_action_text, chamber, sponsor, session, source_url, full_text_url, search_tsv (GIN), UNIQUE(source_id, external_id)`.
  - `public.bill_versions`: `id, bill_id, record_hash, fetched_at, UNIQUE(bill_id, record_hash)` — **tracks fetched record snapshot state, NOT legislative text editions**.
  - `public.bill_actions`: `id, bill_id, action_date, action_text, action_type, chamber`.
  - `public.ingest_failures`: `id, source_id, external_id, error, payload_hash, created_at, resolved_at` (RLS service-role only).
- **Known repo bugs discovered in census (fix before scaling):**
  1. `src/lib/civic/legistar.ts`: `miamidade` uses invalid OCD ID `county:miami_dade` (underscore); canonical pinned OCD ID is `county:miami-dade` (hyphen, `place-12086`).
  2. `src/app/api/ingest/route.ts`: Fans out `PER_PLACE = 10` recent items with `INGEST_CONCURRENCY = 4` and 60s `maxDuration` — lacks full-session pagination, per-host queue limits, and `events` calendar ingestion.
  3. `src/app/coverage/page.tsx`: Reads static `LEGISTAR_JURISDICTIONS` + `FROZEN_LEGISTAR_CLIENTS` config rather than live `data_sources` / `endpoint_checks` telemetry.
  4. Production DB counts (`bills`, `bill_versions`, `bill_actions`, `ingest_failures`) and Vercel cron receipts remain **`unknown`** until an authorized read-only production audit runs.

## 2. Additive Schema Proposal (Zero Destructive Changes)

All new relations are strictly **additive** (`CREATE TABLE IF NOT EXISTS` / nullable `ADD COLUMN IF NOT EXISTS`) with RLS enabled: public `SELECT` for safe catalog/provenance/document metadata; `service_role`-only write + private operational tables.

| Additive Table | Primary Purpose & Keys | Reuses Existing Entities |
|---|---|---|
| `public.legislative_bodies` | Authoritative bodies per geography (`id, jurisdiction_id -> jurisdictions(id), slug UNIQUE, name, chamber_structure, authority_url, clerk_url, timezone, effective_from, effective_to`). | Links to `jurisdictions.id` (supports multi-county cities & consolidated city-counties via `body_geographies` junction). |
| `public.legislative_sessions` | Official sessions & carryover rules (`id, body_id, session_code, name, starts_on, ends_on, carryover_rule, citation_url, UNIQUE(body_id, session_code)`). | Replaces `bills.session = 'UNKNOWN'` default with verified session FK (`bills.session_id` nullable additive column). |
| `public.source_endpoints` | One publisher -> many endpoints (`id, source_id -> data_sources(id), capability, method, url_template, auth_mode, pagination, incremental_field, access_mode, reuse_terms_url, permitted_uses text[], unresolved_uses text[]`). | Extends `data_sources` without breaking existing `slug` lookups. |
| `public.endpoint_checks` | Append-only probe telemetry (`id, endpoint_id, attempted_at, http_status, transport_error, outcome, record_count, newest_action_at, newest_modified_at, evidence_digest, retry_after`). | Powers truthful `/coverage` page (configured vs verified vs stale vs link-only). |
| `public.sync_runs` | Durable checkpoint & completeness cursor per `(endpoint_id, session_id)` (`id, started_at, finished_at, watermark, pages_fetched, items_upserted, completeness, status, error`). | Prevents silent partial syncs; enables resume on timeout. |
| `public.bill_crosswalks` | Maps multiple sources (`congress-gov` + `govinfo-bulk`, or `ca-leginfo-pubinfo` + `openstates-ca`) to a single canonical `bills.id` (`bill_id, source_id, external_id, UNIQUE(source_id, external_id)`). | Preserves existing `bills.id` UUIDs and prevents splitting UTP community votes across duplicate bills. |
| `public.bill_editions` | True legislative text editions (`id, bill_id, edition_code, published_on, content_sha256, media_type, source_url, storage_permission, raw_storage_path, superseding_edition_id, UNIQUE(bill_id, edition_code, content_sha256)`). | Distinct from `bill_versions` (which remains unchanged for snapshot hashes). |
| `public.bill_passages` | Subsection-level chunks for lexical FTS + gated pgvector RAG (`id, edition_id, section_ref, heading_path, page_anchor, seq, token_count, body_text, language, ocr_confidence, search_tsv GIN, embedding vector(1536) nullable`). | Only populated for `storage_permission = 'download'`; never populated for `link-only` / `metadata-plus-link`. |
| `public.legislative_events` & `public.event_measure_links` | Confirmed meetings/hearings/scheduled votes (`id, body_id, source_id, external_event_id, starts_at, timezone, location, agenda_url, status ['scheduled','canceled','held'], last_checked_at`). | Enables Journey 3 ("What is up for a vote this week?") with explicit cancellation tracking. |

## 3. Adapter Priorities (Ordered by Coverage, Evidence Quality & Pilot Value)

1. **Priority 1 — California LegInfo Official Bulk (`ca-leginfo-pubinfo`)**: Daily weekday `pubinfo_{Mon..Sat}.zip` + annual archive from `downloads.leginfo.legislature.ca.gov`. Unblocks **39.36M** California residents with authoritative bill text editions, histories, and votes, bypassing Open States API key dependency and live defect `#1470`.
2. **Priority 2 — GPO GovInfo Bulk XML (`govinfo-bulk`: `BILLSTATUS` + `BILLS`)**: Unauthenticated public-domain federal status & edition XML for all **341.78M** US residents. Pairs with Congress.gov API via `bill_crosswalks` and insulates UTP from LOC API `#505` latency spikes.
3. **Priority 3 — Legistar Calendar/Events + `cook-county` Onboarding**: Extend existing `legistarAdapter` to ingest `/events` + `/eventitems` (with explicit timezone and cancellation reconciliation) across the **27 verified live** configured Legistar clients + newly verified live **`cook-county`** (5.19M residents). Note: skip `/events` on `maricopa` (HTTP 400) and keep the 6 verified stale clients (`sfgov`, `longbeach`, `chulavista`, `miamidade`, `detroit`, `sanantonio`) quarantined as stale until replacement clerk platforms are audited.
4. **Priority 4 — Authorized API Keys & Link-Only Clerk Handoffs**: Provision `CONGRESS_API_KEY` (free `api.data.gov`) and `OPENSTATES_API_KEY` via GCP Secret Manager; request NYC (`nyc`) and Philadelphia (`phila`) Legistar tokens officially; publish verified `link-only` entries for LA City (`lms.lacity.gov`, HTTP 202 WAF) and San Diego (`sandiego.hylandcloud.com`, Hyland OnBase) so residents can immediately follow official dockets without scraping blocked portals.

## 4. Deployment Dependencies, Rollback & Cost Estimate

- **Deployment dependencies:**
  - Vercel Hobby/Pro 60s function timeout cannot run full-session bulk ZIP/XML backfills — run bulk workers (`ca-leginfo-pubinfo`, `govinfo-bulk`) on scheduled GitHub Actions or existing `dell-precision` / `sammy-mac-pro` runner writing via Supabase service-role key, while keeping Vercel `/api/ingest` strictly for lightweight incremental polls.
  - Enable `pgvector` extension in Supabase only when Phase 5 (Evidence Search) starts after lexical FTS baseline passes evaluation.
- **Zero-downtime rollback:**
  - Every migration is purely additive; existing `bills`, `bill_actions`, `bill_versions`, `civic_proposals`, and `vote_events` schemas and UUIDs remain untouched.
  - Any failing adapter can be disabled independently via `data_sources.is_active = false`, retaining last-known records with stale timestamps while public reads continue serving verified rows.
- **Estimated monthly cost (Pilot — Federal + CA + 28 Live Local Legistar):**
  - Upstream data fees: **$0/mo** (GovInfo bulk, CA LegInfo bulk, and 28 public Legistar tenants are free; `api.data.gov` Congress key is free).
  - Storage (Supabase Postgres): ~1.5–4 GB for pilot metadata + Federal/CA bill editions + FTS GIN indexes (fits inside Supabase Pro **$25/mo** base tier).
  - Compute (scheduled sync workers): **$0 incremental** on existing fleet runner (`dell-precision` / Forgejo runner) or within GitHub Actions free minutes.
  - Embeddings (Phase 5 only, after lexical baseline): **~$1–$5 one-time** per 100k passages (reindexing changed editions only).

## 5. Proposed Issue Breakdown (Smallest Next Resident Journey First)

1. **Issue #A (Prerequisite — 0.5d):** Run authorized read-only production DB audit (`jurisdictions`, `data_sources`, `bills`, `bill_versions`, `bill_actions`, `ingest_failures`, deployed SHA, cron receipts) and fix `miami_dade -> miami-dade` OCD-ID typo in `legistar.ts`.
2. **Issue #B (Additive Schema — 1d):** Ship additive migration for `legislative_bodies`, `source_endpoints`, `endpoint_checks`, `sync_runs`, `bill_crosswalks`, `bill_editions`, and `legislative_events`, plus wire `/coverage` to read live `endpoint_checks` instead of static arrays.
3. **Issue #C (Smallest Working Resident Journey — 2d):** Pilot **Journey 1 + Journey 3** for **Los Angeles County (`lacounty`) + California (`ca-leginfo-pubinfo`) + Federal (`govinfo-bulk`) + one verified city (`sanjose` or `seattle`)**: ingest confirmed upcoming Legistar `/events` with local time/timezone/agenda link + explicit `link-only` card for Los Angeles City (`lms.lacity.gov`) so an LA resident immediately sees City (link-only), LA County (live), California (live), and Federal (live) separately with clickable official sources.
4. **Issue #D (Journey 2 — 2d):** Ingest GovInfo `BILLS` XML + CA LegInfo text editions into `bill_editions` & `bill_passages` with subsection diff view comparing two named editions.
5. **Issue #E (AutoResearch Gate — 2d):** Build `scripts/civic/evaluate.mjs`, author 200 dual-reviewed gold questions (120 dev / 80 holdout) over permission-cleared fixtures, establish lexical FTS baseline, and run bounded `research/retrieval.json` tuning loop.
