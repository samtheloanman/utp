# UTP Legislative Atlas — Source Coverage Report

> Deterministically generated from machine JSONL artifacts (`roster.jsonl`, `crosswalk.jsonl`, `bodies.jsonl`, `endpoints.jsonl`, `probes.jsonl`, `gaps.jsonl`).
> Repo baseline commit: `e4935eb` · Run date: `2026-12-23` · Census denominator: **Vintage 2025 (`POPESTIMATE2025`)** · OCD commit: `795b0ae04ad199e32a40e20037cc083109b58c8b`.

## 1. Evidence Baseline & Production State Transparency

| Dimension | Count / Status | Evidence Basis |
|---|---|---|
| Unique frozen roster geographies | **269** | Deterministic Census Vintage 2025 union across all required cohorts (0 OCD unmatched) |
| Configured UTP sources in repo | **35** (1 Federal, 1 State CA, 33 Legistar local) | Parsed from `src/lib/civic/legistar.ts`, `congress.ts`, `openstates.ts` @ `e4935eb` |
| Configured Legistar clients verified LIVE today | **27 / 33** | Live bounded OData `matters`, `bodies`, `events` GET probes on 2026-12-23 |
| Configured Legistar clients STALE / ARCHIVED today | **6 / 33** | `newest_modified_at` > 180d old or empty (`legistar-chulavista, legistar-detroit, legistar-longbeach, legistar-miamidade, legistar-sanantonio, legistar-sfgov`) |
| Configured Legistar clients AUTH/ERROR today | **0 / 33** | `none` |
| Legislative endpoints probed | **116** (+ 1 adjacent Federal Register) | `endpoints.jsonl` + `probes.jsonl` |
| Production DB ingested rows (`bills`, `bill_versions`, `bill_actions`) | **`unknown`** | Read-only census worktree had no production Supabase credentials or Vercel cron logs |
| Publicly visible bills in production | **`unknown`** | Cannot verify live deployment row counts without authorized read-only DB access |

> [!IMPORTANT]
> **Population non-additivity rule (PLAN.md §3):** City, county, state, and federal populations overlap geographically. Cohort population sums below are reported strictly within each cohort and are **never summed across levels**; unique cross-level incremental reach is marked `unknown` without a non-overlapping polygon crosswalk.

## 2. Denominator & Verification by Cohort

| Cohort | Denominator | Configured in Repo | Verified Live | Auth-Gated | Stale/Archived | Link-Only | Unmapped (Pending Audit) | Within-Cohort Pop (2025) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Federal (US Congress) | 1 | 1 | 1 | 0 | 0 | 0 | 0 | 341,784,857 |
| State (All 50 States + DC) | 51 | 1 | 1 | 1 | 0 | 0 | 49 | 341,784,857 |
| Local Priority: Top 50 Incorporated Places | 50 | 18 | 14 | 2 | 4 | 2 | 28 | 51,316,953 |
| Local Priority: Counties > 1,000,000 | 50 | 8 | 8 | 0 | 1 | 0 | 41 | 101,929,965 |
| Local Priority: Top 50 Counties | 50 | 8 | 8 | 0 | 1 | 0 | 41 | 101,929,965 |
| California: All 58 Counties | 58 | 2 | 2 | 0 | 0 | 0 | 56 | 39,355,309 |
| California: Incorporated Cities > 100,000 | 76 | 11 | 8 | 0 | 3 | 2 | 63 | 20,124,293 |
| Local Exception: City & County of Honolulu | 1 | 0 | 0 | 0 | 0 | 0 | 1 | 988,703 |
| Existing Repo Configured Legistar Clients | 33 | 33 | 27 | 0 | 6 | 0 | 0 | 40,816,370 |

## 3. Endpoints by Level & Access Mode (Excluding Adjacent Rulemaking)

| Level | Probed Endpoints | Configured | Verified Live | Stale/Archived | Auth-Needed | Other/Error | `download` | `metadata-plus-link` | `link-only` | `pending-review` | Ingested (Prod) | Publicly Visible (Prod) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|---|
| federal | 4 | 4 | 3 | 0 | 1 | 0 | 4 | 0 | 0 | 0 | `unknown` | `unknown` |
| state | 4 | 3 | 2 | 0 | 2 | 0 | 2 | 1 | 0 | 1 | `unknown` | `unknown` |
| county | 30 | 27 | 27 | 2 | 0 | 1 | 0 | 28 | 0 | 2 | `unknown` | `unknown` |
| municipal | 78 | 72 | 63 | 9 | 4 | 2 | 0 | 67 | 2 | 9 | `unknown` | `unknown` |

## 4. Endpoints by Platform

| Platform | Verified Live | Stale/Archived | Auth-Needed | Other/Error | Total |
|---|---:|---:|---:|---:|---:|
| `ca-leginfo-pubinfo` | 1 | 0 | 0 | 0 | 1 |
| `congress-gov-api-v3` | 0 | 0 | 1 | 0 | 1 |
| `govinfo-bulkdata` | 3 | 0 | 0 | 0 | 3 |
| `hyland-onbase` | 1 | 0 | 0 | 0 | 1 |
| `lacity-lms` | 0 | 0 | 0 | 1 | 1 |
| `legistar-webapi-v1` | 89 | 11 | 4 | 2 | 106 |
| `ny-open-legislation-v3` | 0 | 0 | 1 | 0 | 1 |
| `openstates-api-v3` | 1 | 0 | 1 | 0 | 2 |

## 5. Endpoints by Capability

| Capability | Verified Live | Stale/Archived | Auth-Needed | Other/Error | Total |
|---|---:|---:|---:|---:|---:|
| `bill_detail` | 1 | 0 | 0 | 0 | 1 |
| `bills_list` | 28 | 6 | 5 | 0 | 39 |
| `bodies` | 34 | 0 | 1 | 0 | 35 |
| `bulk_database` | 1 | 0 | 0 | 0 | 1 |
| `bulk_status` | 1 | 0 | 0 | 0 | 1 |
| `bulk_text` | 1 | 0 | 0 | 0 | 1 |
| `events_calendar` | 27 | 5 | 1 | 2 | 35 |
| `human_portal` | 1 | 0 | 0 | 1 | 2 |
| `openapi_schema` | 1 | 0 | 0 | 0 | 1 |

## 6. All 33 Configured Legistar Clients — 2026-12-23 Retest Matrix

| Client | Jurisdiction | Level | Matters HTTP | Matters Outcome | Newest Modified | Events Outcome | Bodies Outcome | Repo `FROZEN_LEGISTAR_CLIENTS` | Drift? |
|---|---|---|---:|---|---|---|---|---|---|
| `baltimore` | Baltimore city, MD | municipal | 200 | `verified_live` | `2026-12-22` | `verified_live` | `verified_live` | no | **Match** |
| `boston` | Boston city, MA | municipal | 200 | `verified_live` | `2026-12-22` | `verified_live` | `verified_live` | no | **Match** |
| `chulavista` | Chula Vista city, CA | municipal | 200 | `verified_stale_archived` | `2024-08-13` | `verified_stale_archived` | `verified_live` | yes | **Match** |
| `columbus` | Columbus city, OH | municipal | 200 | `verified_live` | `2026-12-23` | `verified_live` | `verified_live` | no | **Match** |
| `denver` | Denver city, CO | municipal | 200 | `verified_live` | `2026-12-22` | `verified_live` | `verified_live` | no | **Match** |
| `detroit` | Detroit city, MI | municipal | 200 | `verified_stale_archived` | `2018-03-16` | `verified_stale_archived` | `verified_live` | yes | **Match** |
| `fresno` | Fresno city, CA | municipal | 200 | `verified_live` | `2026-12-23` | `verified_live` | `verified_live` | no | **Match** |
| `hillsboroughcounty` | Hillsborough County, FL | county | 200 | `verified_live` | `2026-12-22` | `verified_live` | `verified_live` | no | **Match** |
| `kansascity` | Kansas City city, MO | municipal | 200 | `verified_live` | `2026-12-22` | `verified_live` | `verified_live` | no | **Match** |
| `kingcounty` | King County, WA | county | 200 | `verified_live` | `2026-12-22` | `verified_live` | `verified_live` | no | **Match** |
| `lacounty` | Los Angeles County, CA | county | 200 | `verified_live` | `2026-12-23` | `verified_live` | `verified_live` | no | **Match** |
| `longbeach` | Long Beach city, CA | municipal | 200 | `verified_stale_archived` | `2025-01-17` | `verified_stale_archived` | `verified_live` | yes | **Match** |
| `louisville` | Louisville/Jefferson County metro government (balance), KY | municipal | 200 | `verified_live` | `2026-12-22` | `verified_live` | `verified_live` | no | **Match** |
| `maricopa` | Maricopa County, AZ | county | 200 | `verified_live` | `2026-12-22` | `http_error` | `verified_live` | no | **Match** |
| `mecklenburg` | Mecklenburg County, NC | county | 200 | `verified_live` | `2026-12-22` | `verified_live` | `verified_live` | no | **Match** |
| `miamidade` | Miami-Dade County, FL | county | 200 | `verified_stale_archived` | `2018-07-14` | `verified_stale_archived` | `verified_live` | yes | **Match** |
| `milwaukee` | Milwaukee city, WI | municipal | 200 | `verified_live` | `2026-12-22` | `verified_live` | `verified_live` | no | **Match** |
| `nashville` | Nashville-Davidson metropolitan government (balance), TN | municipal | 200 | `verified_live` | `2026-12-22` | `verified_live` | `verified_live` | no | **Match** |
| `oakland` | Oakland city, CA | municipal | 200 | `verified_live` | `2026-12-23` | `verified_live` | `verified_live` | no | **Match** |
| `phoenix` | Phoenix city, AZ | municipal | 200 | `verified_live` | `2026-12-23` | `verified_live` | `verified_live` | no | **Match** |
| `pima` | Pima County, AZ | county | 200 | `verified_live` | `2026-12-18` | `verified_live` | `verified_live` | no | **Match** |
| `pittsburgh` | Pittsburgh city, PA | municipal | 200 | `verified_live` | `2026-12-22` | `verified_live` | `verified_live` | no | **Match** |
| `riversideca` | Riverside city, CA | municipal | 200 | `verified_live` | `2026-12-23` | `verified_live` | `verified_live` | no | **Match** |
| `sacramento` | Sacramento city, CA | municipal | 200 | `verified_live` | `2026-12-23` | `verified_live` | `verified_live` | no | **Match** |
| `sanantonio` | San Antonio city, TX | municipal | 200 | `verified_stale_archived` | `2026-04-02` | `verified_stale_archived` | `verified_live` | yes | **Match** |
| `sanbernardino` | San Bernardino city, CA | municipal | 200 | `verified_live` | `2026-12-23` | `verified_live` | `verified_live` | no | **Match** |
| `sanjose` | San Jose city, CA | municipal | 200 | `verified_live` | `2026-12-23` | `verified_live` | `verified_live` | no | **Match** |
| `sanmateocounty` | San Mateo County, CA | county | 200 | `verified_live` | `2026-12-22` | `verified_live` | `verified_live` | no | **Match** |
| `santaclara` | Santa Clara city, CA | municipal | 200 | `verified_live` | `2026-12-23` | `verified_live` | `verified_live` | no | **Match** |
| `seattle` | Seattle city, WA | municipal | 200 | `verified_live` | `2026-12-22` | `verified_live` | `verified_live` | no | **Match** |
| `sfgov` | San Francisco city, CA | municipal | 200 | `verified_stale_archived` | `2025-11-03` | `http_error` | `verified_live` | yes | **Match** |
| `stockton` | Stockton city, CA | municipal | 200 | `verified_live` | `2026-12-22` | `verified_live` | `verified_live` | no | **Match** |
| `wake` | Wake County, NC | county | 200 | `verified_live` | `2026-12-21` | `verified_live` | `verified_live` | no | **Match** |

## 7. Top Two Next Adapters (Ranked by Incremental Coverage, Evidence Quality & Effort)

1. **California Legislative Information Official Bulk Database (`downloads.leginfo.legislature.ca.gov` — `pubinfo_yyyy.zip` + daily weekday `pubinfo_{Mon..Sat}.zip`)**
   - **Incremental coverage:** Covers all **39,355,309** California residents (100% of the State pilot + authoritative state layer for all 58 CA counties and 76 CA cities > 100k) with zero API key dependency and full historical text editions back to 1989.
   - **Evidence quality:** Authoritative primary source from California Office of Legislative Counsel; directly resolves Open States upstream defect `#1470` (CA 2027–2028 Senate bills SB 1–SB 40 missing from Open States API as of 2026-12-23). Verified HTTP 200 live index (34 ZIP archives) with full bill text editions, histories, votes, and statutory cross-references.
   - **Effort:** Medium (1–2 engineering days for a scheduled streaming ZIP/TSV parser writing into additive `editions`/`actions` tables; zero paid API tiers).
2. **GPO GovInfo Bulk XML (`www.govinfo.gov/bulkdata/BILLSTATUS` + `BILLS`) paired with Verified Unconfigured Legistar Tenant `cook-county` (Cook County, IL)**
   - **Incremental coverage:** GovInfo unlocks **100% of U.S. Federal bill status + full-text XML editions** (**341,784,857** US residents, public domain 17 U.S.C. § 105, zero API key, immune to Congress.gov API `#505` 90s latency spikes). Adding verified live Legistar tenant `cook-county` (Cook County, IL — #2 US county, **5,194,625** Vintage 2025 pop, verified HTTP 200 live on `matters`, `bodies`, AND `events`) reuses the existing Legistar adapter at near-zero engineering cost. *(Note: `phila` and `nyc` both returned HTTP 403 `auth_needed` in live probes and are excluded until authorized tokens are provisioned.)*
   - **Evidence quality:** GovInfo is the official GPO system of record with deterministic package IDs and edition codes (`ih`, `rh`, `eh`, `enr`) required for Journey 2 ("What changed in this bill?"); `cook-county` exposes both `matters` (modified 2026-12-21) and upcoming `events` (2027-01-06).
   - **Effort:** Low–Medium (< 1 day for `cook-county` config + Legistar `events` ingestion; 1–2 days for GovInfo XML edition/status ingestor).

## 8. Uncertainty & Unresolved Items Inventory

Total individual gap records in `gaps.jsonl`: **295**.

| Gap Category | Count | Pilot-Blocking? |
|---|---:|---|
| `unmapped_roster_jurisdiction` | 228 | No |
| `reuse_terms_unresolved` | 41 | No |
| `stale_archived_endpoint` | 11 | No |
| `auth_key_missing` | 7 | YES (2) |
| `upstream_data_defect` | 3 | No |
| `endpoint_error` | 2 | No |
| `prod_db_state_unknown` | 1 | YES (1) |
| `eval_corpus_not_built` | 1 | No |
| `blocked_or_403` | 1 | No |

### High-Priority Unresolved / Contradictory Rows (Individual Listing)

- **`gap-prod-db-state-unknown`** (`prod_db_state_unknown`, severity `high`): Production Supabase table counts, deployed Vercel SHA, and cron receipts are unverified in this read-only run. — *Remediation:* Run read-only SQL count queries against production Supabase (jurisdictions, data_sources, bills, bill_versions, bill_actions, ingest_failures) and compare deployed SHA against e4935eb before Stage 3 migrations.
- **`gap-miamidade-ocd-typo`** (`upstream_data_defect`, severity `medium`): src/lib/civic/legistar.ts uses invalid OCD ID county:miami_dade (underscore) instead of canonical county:miami-dade (hyphen). — *Remediation:* Correct ocdId via crosswalk migration without mutating existing bill UUIDs.
- **`gap-openstates-ca-sb-missing-1470`** (`upstream_data_defect`, severity `high`): Open States issue #1470 (2026-12-11, open) reports CA 2027-2028 Senate bills SB 1 to SB 40 missing from API. — *Remediation:* Ingest California directly from official downloads.leginfo.legislature.ca.gov pubinfo ZIPs for pilot completeness and treat Open States as secondary discovery.
- **`gap-congress-api-latency-505`** (`upstream_data_defect`, severity `medium`): Congress.gov API issue #505 (2026-12-05, active 2026-12-22) documents intermittent 90+ second latency. — *Remediation:* Use GovInfo bulk BILLSTATUS/BILLS XML for full backfill and edition text; pair Congress.gov API with per-host retries and >15s timeout rather than synchronous Vercel page reads.
- **`gap-eval-corpus-not-built`** (`eval_corpus_not_built`, severity `medium`): AutoResearch offline retrieval experiments not run: evaluator script, 200 human-reviewed questions, and permission-cleared full-text fixtures do not exist yet. — *Remediation:* Build permission-cleared corpus (GovInfo + CA LegInfo + verified pilot city), author 200 gold questions (120 dev / 80 holdout), and freeze evaluator before running trials.
- **`gap-auth-ep-congress-bills`** (`auth_key_missing`, severity `high`): ep-congress-bills returned HTTP 403 (HTTP 403 (authentication or token required) (CONGRESS_API_KEY not configured in read-only census environment)). — *Remediation:* Provision authorized key via Secret Manager / approved store or request municipal API token; do not bypass auth.
- **`gap-auth-ep-openstates-ca-bills`** (`auth_key_missing`, severity `high`): ep-openstates-ca-bills returned HTTP 403 (HTTP 403 (authentication or token required) (OPENSTATES_API_KEY not configured in read-only census environment)). — *Remediation:* Provision authorized key via Secret Manager / approved store or request municipal API token; do not bypass auth.
- **`gap-auth-ep-ny-openleg-bills`** (`auth_key_missing`, severity `medium`): ep-ny-openleg-bills returned HTTP 401 (HTTP 401 (authentication or token required) (NY Open Legislation requires free API key)). — *Remediation:* Provision authorized key via Secret Manager / approved store or request municipal API token; do not bypass auth.
- **`gap-stale-ep-legistar-sfgov-matters`** (`stale_archived_endpoint`, severity `medium`): ep-legistar-sfgov-matters is stale/archived (newest_modified=2025-11-03, records=3). — *Remediation:* Keep marked stale in data_sources to preserve bill UUIDs; locate replacement clerk platform (e.g., PrimeGov/OnBase/custom portal) before re-enabling.
- **`gap-err-ep-legistar-sfgov-events`** (`endpoint_error`, severity `medium`): ep-legistar-sfgov-events probe failed with outcome=http_error (http=400). — *Remediation:* Verify official clerk home page and endpoint URL; keep out of confirmed-active totals until resolved.
- **`gap-stale-ep-legistar-longbeach-matters`** (`stale_archived_endpoint`, severity `medium`): ep-legistar-longbeach-matters is stale/archived (newest_modified=2025-01-17, records=3). — *Remediation:* Keep marked stale in data_sources to preserve bill UUIDs; locate replacement clerk platform (e.g., PrimeGov/OnBase/custom portal) before re-enabling.
- **`gap-stale-ep-legistar-longbeach-events`** (`stale_archived_endpoint`, severity `medium`): ep-legistar-longbeach-events is stale/archived (newest_modified=2023-10-26, records=3). — *Remediation:* Keep marked stale in data_sources to preserve bill UUIDs; locate replacement clerk platform (e.g., PrimeGov/OnBase/custom portal) before re-enabling.
- **`gap-stale-ep-legistar-chulavista-matters`** (`stale_archived_endpoint`, severity `medium`): ep-legistar-chulavista-matters is stale/archived (newest_modified=2024-08-13, records=3). — *Remediation:* Keep marked stale in data_sources to preserve bill UUIDs; locate replacement clerk platform (e.g., PrimeGov/OnBase/custom portal) before re-enabling.
- **`gap-stale-ep-legistar-chulavista-events`** (`stale_archived_endpoint`, severity `medium`): ep-legistar-chulavista-events is stale/archived (newest_modified=2021-05-14, records=3). — *Remediation:* Keep marked stale in data_sources to preserve bill UUIDs; locate replacement clerk platform (e.g., PrimeGov/OnBase/custom portal) before re-enabling.
- **`gap-err-ep-legistar-maricopa-events`** (`endpoint_error`, severity `medium`): ep-legistar-maricopa-events probe failed with outcome=http_error (http=400). — *Remediation:* Verify official clerk home page and endpoint URL; keep out of confirmed-active totals until resolved.
- **`gap-stale-ep-legistar-miamidade-matters`** (`stale_archived_endpoint`, severity `medium`): ep-legistar-miamidade-matters is stale/archived (newest_modified=2018-07-14, records=3). — *Remediation:* Keep marked stale in data_sources to preserve bill UUIDs; locate replacement clerk platform (e.g., PrimeGov/OnBase/custom portal) before re-enabling.
- **`gap-stale-ep-legistar-miamidade-events`** (`stale_archived_endpoint`, severity `medium`): ep-legistar-miamidade-events is stale/archived (newest_modified=2018-06-15, records=3). — *Remediation:* Keep marked stale in data_sources to preserve bill UUIDs; locate replacement clerk platform (e.g., PrimeGov/OnBase/custom portal) before re-enabling.
- **`gap-stale-ep-legistar-detroit-matters`** (`stale_archived_endpoint`, severity `medium`): ep-legistar-detroit-matters is stale/archived (newest_modified=2018-03-16, records=3). — *Remediation:* Keep marked stale in data_sources to preserve bill UUIDs; locate replacement clerk platform (e.g., PrimeGov/OnBase/custom portal) before re-enabling.
- **`gap-stale-ep-legistar-detroit-events`** (`stale_archived_endpoint`, severity `medium`): ep-legistar-detroit-events is stale/archived (newest_modified=2017-04-27, records=3). — *Remediation:* Keep marked stale in data_sources to preserve bill UUIDs; locate replacement clerk platform (e.g., PrimeGov/OnBase/custom portal) before re-enabling.
- **`gap-stale-ep-legistar-sanantonio-matters`** (`stale_archived_endpoint`, severity `medium`): ep-legistar-sanantonio-matters is stale/archived (newest_modified=2026-04-02, records=3). — *Remediation:* Keep marked stale in data_sources to preserve bill UUIDs; locate replacement clerk platform (e.g., PrimeGov/OnBase/custom portal) before re-enabling.
- **`gap-stale-ep-legistar-sanantonio-events`** (`stale_archived_endpoint`, severity `medium`): ep-legistar-sanantonio-events is stale/archived (newest_modified=2021-09-27, records=3). — *Remediation:* Keep marked stale in data_sources to preserve bill UUIDs; locate replacement clerk platform (e.g., PrimeGov/OnBase/custom portal) before re-enabling.
- **`gap-auth-ep-legistar-phila-matters`** (`auth_key_missing`, severity `medium`): ep-legistar-phila-matters returned HTTP 403 (HTTP 403 from Legistar WebAPI (access restricted)). — *Remediation:* Provision authorized key via Secret Manager / approved store or request municipal API token; do not bypass auth.
- **`gap-auth-ep-legistar-phila-bodies`** (`auth_key_missing`, severity `medium`): ep-legistar-phila-bodies returned HTTP 403 (HTTP 403 from Legistar WebAPI (access restricted)). — *Remediation:* Provision authorized key via Secret Manager / approved store or request municipal API token; do not bypass auth.
- **`gap-auth-ep-legistar-phila-events`** (`auth_key_missing`, severity `medium`): ep-legistar-phila-events returned HTTP 403 (HTTP 403 from Legistar WebAPI (access restricted)). — *Remediation:* Provision authorized key via Secret Manager / approved store or request municipal API token; do not bypass auth.
- **`gap-auth-ep-legistar-nyc-matters`** (`auth_key_missing`, severity `high`): ep-legistar-nyc-matters returned HTTP 403 (HTTP 403 from Legistar WebAPI (access restricted)). — *Remediation:* Provision authorized key via Secret Manager / approved store or request municipal API token; do not bypass auth.
- **`gap-err-ep-lacity-lms-portal`** (`blocked_or_403`, severity `medium`): ep-lacity-lms-portal probe failed with outcome=blocked (http=202). — *Remediation:* Verify official clerk home page and endpoint URL; keep out of confirmed-active totals until resolved.

### Unmapped Roster Geographies (228 Individual Rows)

Every unmapped geography inside the frozen 269-row denominator is recorded individually in `gaps.jsonl` (`gap-unmapped-*`). Summary by cohort membership:

| Level | Unmapped Count | Sample Unmapped Geographies (Top by 2025 Pop) |
|---|---:|---|
| state | 49 | Texas (31,709,821), Florida (23,462,518), Pennsylvania (13,059,432), Illinois (12,719,141), Ohio (11,900,510), Georgia (11,302,748), North Carolina (11,197,968), Michigan (10,127,884) |
| county | 89 | Harris County, TX (5,045,026), San Diego County, CA (3,282,248), Orange County, CA (3,149,507), Dallas County, TX (2,661,397), Kings County, NY (2,653,963), Riverside County, CA (2,544,916), Clark County, NV (2,407,226), Queens County, NY (2,358,182) |
| municipal | 90 | Chicago city, IL (2,731,585), Houston city, TX (2,397,315), Dallas city, TX (1,329,491), Fort Worth city, TX (1,028,117), Jacksonville city, FL (1,017,689), Austin city, TX (1,002,632), Charlotte city, NC (964,784), Indianapolis city (balance), IN (901,116) |

> **Scope boundary:** Discovery is strictly bounded to the 269-row frozen Vintage 2025 roster above. No claim of exhaustive coverage outside the frozen denominator is made.
