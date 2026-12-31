# UTP Legislative Atlas — AutoResearch Retrieval Evaluation Contract

> **Status: EXPERIMENT DESIGNED, NOT RUN.**
> Per `PROMPT.md` and `PLAN.md` §§8–10, offline retrieval trials MUST NOT be executed until (1) the deterministic evaluator (`scripts/civic/evaluate.mjs`), (2) the 200 human-reviewed gold questions with dual-reviewer adjudication, and (3) permission-cleared full-text edition fixtures exist. None of those three prerequisites exist at baseline commit `e4935eb`.

## 1. Frozen Corpus & Permission Gate

Only documents with verified `access_mode = "download"` and cleared `embed_rag` / `cache_text` permissions enter the retrieval corpus:
1. **Federal (`US`):** GPO GovInfo `BILLS` XML editions + `BILLSTATUS` metadata (public domain, 17 U.S.C. § 105).
2. **State (`US-CA`):** California Legislative Counsel `pubinfo` bill text editions & histories (public record; verify statutory disclaimer wording before commercial redistribution).
3. **County & Municipal (Pilot):** Metadata + verified clerk excerpts ONLY where `access_mode = "download"` is established; all `metadata-plus-link` and `link-only` municipal records (including current Legistar tenants with unresolved attachment terms) are strictly **excluded from full-text embedding** and tested as abstention / link-handoff cases.

**Chunking & Provenance Invariant (frozen across baseline & trials):**
- Hierarchy: `measure -> edition -> chapter -> section -> subsection -> passage`.
- Passage window: `350–700` tokens, split on subsection boundaries, retaining parent headings, `edition_code`, page anchors, original language, and OCR confidence score (quarantine OCR confidence `< 0.85`).
- Structured pre-filter ALWAYS runs before ranking: exact bill-ID alias resolution + `(jurisdiction_id, session, edition_scope, access_mode)` filter. Semantic similarity NEVER decides legal status or current-in-force law.

## 2. Frozen Gold Dataset (200 Questions)

- **Composition:** 200 human-reviewed questions (`50` Federal, `50` State, `50` County, `50` City), grouped by **measure family** (so amendments/editions of the same bill never leak across splits) into:
  - **Development split (`dev`):** 120 questions (30 per level) — used for bounded configuration tuning.
  - **Holdout split (`test`):** 80 questions (20 per level) — **sealed**; evaluated **once** on the final winning config.
- **Mandatory adversarial slices (included across both splits):**
  1. Reused bill numbers across sessions/jurisdictions (e.g., `H.R. 1` 118th vs 119th Congress; `AB 1` vs `SB 1`).
  2. Multi-edition diffs ("What changed between Introduced and Enrolled?") requiring both named editions.
  3. Canceled meetings / postponed agenda items (must NOT claim an upcoming vote).
  4. Restricted / `link-only` municipal attachments (must abstain from summarizing unseen text and return verified metadata + official clerk link).
  5. Unanswerable / out-of-scope questions (must abstain).
  6. Multi-county cities & unincorporated county applicability (e.g., Los Angeles City vs unincorporated LA County; Houston across 4 counties).
  7. Contradictory primary vs aggregator records (e.g., Open States vs CA LegInfo; GovInfo vs Congress.gov).
- **Label schema per question:** `question_id`, `level`, `measure_family_id`, `split`, `as_of_date`, `query`, `expected_measure_ids[]`, `expected_edition_ids[]`, `supporting_passage_ids[]`, `acceptable_answer_points[]`, `must_abstain`, `slice_tags[]`, `adjudicated_by[]` (2 reviewers on any dispute).

## 3. Frozen Evaluator Interface & Guardrails

**Command (post-implementation):**
```bash
node scripts/civic/evaluate.mjs --split dev --config research/retrieval.json
```

**Required JSON stdout contract:**
```json
{
  "pass": false,
  "split": "dev",
  "macro_recall_at_5": 0.0,
  "per_level": {
    "federal": { "recall_at_5": 0.0, "numerator": 0, "denominator": 30 },
    "state": { "recall_at_5": 0.0, "numerator": 0, "denominator": 30 },
    "county": { "recall_at_5": 0.0, "numerator": 0, "denominator": 30 },
    "municipal": { "recall_at_5": 0.0, "numerator": 0, "denominator": 30 }
  },
  "exact_id_resolution_rate": 0.0,
  "wrong_jurisdiction_citations": 0,
  "superseded_as_current_citations": 0,
  "supported_factual_claim_rate": 0.0,
  "negative_abstention_rate": 0.0,
  "p95_latency_ms": 0,
  "cost_usd_per_1k_queries": 0.0,
  "failure_ids": []
}
```

**Hard Acceptance Guardrails (ALL must pass to keep a candidate):**
1. Macro-average `Recall@5` across all 4 levels (answerable queries) **>= 0.90**.
2. Per-level `Recall@5` **>= 0.85** for every level (report exact numerators/denominators).
3. Unambiguous exact bill-ID resolution **= 100%**.
4. Wrong-jurisdiction citations **= 0**.
5. Superseded edition cited as current law **= 0**.
6. Human-audited supported factual claim rate **>= 95%** (URL alone does NOT count as claim support).
7. Negative / restricted-doc abstention accuracy **>= 95%**.

## 4. Bounded Experiment Protocol (AutoResearch Loop)

- **Only mutable file:** `research/retrieval.json` (lexical weights, RRF `k`, candidate depth `top_k`, neighbor clause expansion `±1` subsection, query-type routing thresholds).
- **Immutable files during tuning:** corpus, chunking, gold labels, `scripts/civic/evaluate.mjs`, access-control filters, holdout split.
- **Step 0 (Mandatory Lexical Baseline):** Run Postgres FTS / BM25 + exact-ID alias resolution with dense embeddings disabled (`dense_weight = 0`). Record baseline in `autoresearch-results.tsv` before testing any embedding/hybrid candidate.
- **Run budget:** One hypothesis per run, **maximum 15 runs**, **<= 5 minutes per run**.
- **Circuit breakers:**
  - After **3 consecutive misses**, switch parameter family (e.g., from RRF `k` to neighbor expansion or lexical field weights).
  - After **5 consecutive misses**, stop and reassess chunking/metadata design outside the tuning loop.
  - Stop immediately upon meeting target + all guardrails or exhausting 15 runs.
- **Logging:** Append every run (wins AND failures) to `autoresearch-results.tsv` with columns: `run_id`, `timestamp_utc`, `hypothesis`, `config_diff`, `macro_recall_at_5`, `min_level_recall_at_5`, `guardrail_regressions`, `p95_latency_ms`, `decision` (`keep` | `revert`).
- **Final holdout check:** Run the single best dev configuration **once** on `--split test`. If holdout fails any guardrail, revert to the lexical baseline and surface concrete failure IDs + remediation.
