#!/usr/bin/env python3
"""Deterministic UTP Legislative Atlas roster & OCD crosswalk builder.

Downloads (or reads cached) U.S. Census Bureau Vintage 2025 PEP CSVs and pinned
Open Civic Data `country-us.csv`, then emits `roster.jsonl`, `crosswalk.jsonl`,
and `sources_census_ocd.json` under the target output directory.
"""

from __future__ import annotations

import argparse
import csv
import datetime as dt
import hashlib
import json
import re
import tempfile
import urllib.request
from pathlib import Path
from typing import Any

USER_AGENT = "UnitingThePeople/1.0"
OCD_COMMIT = "795b0ae04ad199e32a40e20037cc083109b58c8b"

SOURCE_URLS = {
    "NST-EST2025-ALLDATA.csv": (
        "https://www2.census.gov/programs-surveys/popest/datasets/2020-2025/state/totals/NST-EST2025-ALLDATA.csv"
    ),
    "co-est2025-alldata.csv": (
        "https://www2.census.gov/programs-surveys/popest/datasets/2020-2025/counties/totals/co-est2025-alldata.csv"
    ),
    "sub-est2025.csv": (
        "https://www2.census.gov/programs-surveys/popest/datasets/2020-2025/cities/totals/sub-est2025.csv"
    ),
    "ocd-country-us.csv": (
        f"https://raw.githubusercontent.com/opencivicdata/ocd-division-ids/{OCD_COMMIT}/identifiers/country-us.csv"
    ),
}

STATE_FIPS_TO_ABBR: dict[str, str] = {
    "01": "AL", "02": "AK", "04": "AZ", "05": "AR", "06": "CA", "08": "CO", "09": "CT",
    "10": "DE", "11": "DC", "12": "FL", "13": "GA", "15": "HI", "16": "ID", "17": "IL",
    "18": "IN", "19": "IA", "20": "KS", "21": "KY", "22": "LA", "23": "ME", "24": "MD",
    "25": "MA", "26": "MI", "27": "MN", "28": "MS", "29": "MO", "30": "MT", "31": "NE",
    "32": "NV", "33": "NH", "34": "NJ", "35": "NM", "36": "NY", "37": "NC", "38": "ND",
    "39": "OH", "40": "OK", "41": "OR", "42": "PA", "44": "RI", "45": "SC", "46": "SD",
    "47": "TN", "48": "TX", "49": "UT", "50": "VT", "51": "VA", "53": "WA", "54": "WV",
    "55": "WI", "56": "WY",
}

CONSOLIDATED_BALANCE_GEOID_MAP: dict[str, tuple[str, str]] = {
    "1836003": ("1836000", "Indianapolis consolidated city balance (FUNCSTAT=F); SUMLEV=170 consolidated total is 910,638; matched OCD row via consolidated GEOID 1836000."),
    "4752006": ("4752004", "Nashville-Davidson consolidated metro balance (FUNCSTAT=F); SUMLEV=170 consolidated total is 745,904; OCD advises county:davidson for government stats."),
    "2148006": ("2148003", "Louisville/Jefferson County metro balance (FUNCSTAT=F); SUMLEV=170 consolidated total is 795,222; OCD advises county:jefferson for government stats."),
}

KNOWN_CONSOLIDATED_OR_INDEPENDENT: dict[str, str] = {
    "1150000": "Washington city (FUNCSTAT=N) is coterminous with the District of Columbia (state-equivalent 11 and county-equivalent 11001); Council of the District of Columbia serves as both state-level and municipal legislature.",
    "0667000": "Consolidated City and County of San Francisco (coterminous with San Francisco County 06075); single Board of Supervisors serves both county and municipal roles.",
    "0820000": "Consolidated City and County of Denver (coterminous with Denver County 08031); single Denver City Council serves both roles.",
    "4260000": "Consolidated City and County of Philadelphia (coterminous with Philadelphia County 42101); single Philadelphia City Council serves both roles.",
    "1235000": "Consolidated City of Jacksonville with Duval County (12031); three beaches municipalities and Baldwin remain separate, so Duval County pop exceeds Jacksonville city pop.",
    "2404000": "Baltimore city is an independent city (also Census county-equivalent 24510), not part of Baltimore County (24005).",
    "5182000": "Virginia Beach city is a Virginia independent city (also Census county-equivalent 51810), outside any county government.",
    "15003": "City and County of Honolulu (exception cohort): Hawaii has zero SUMLEV=162 incorporated places; Honolulu County operates a consolidated municipal/county council.",
    "06075": "Coterminous with San Francisco city (0667000); avoid double-counting population across city and county totals.",
    "12031": "Largely consolidated with Jacksonville city (1235000) except Atlantic Beach, Baldwin, Jacksonville Beach, and Neptune Beach.",
}

# Verified OCD row IDs for places whose Census balance/consolidated GEOID lacks a direct census_geoid column in OCD
VERIFIED_OCD_FALLBACK_IDS: dict[str, str] = {
    "4752006": "ocd-division/country:us/state:tn/place:nashville",
    "2148006": "ocd-division/country:us/state:ky/place:louisville",
    "1150000": "ocd-division/country:us/district:dc",
    "11": "ocd-division/country:us/district:dc",
    "00": "ocd-division/country:us",
}


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 16), b""):
            h.update(chunk)
    return h.hexdigest()


def fetch_https_bytes(url: str, timeout: int = 60) -> bytes:
    if not url.startswith("https://"):
        raise ValueError(f"Refusing non-HTTPS URL: {url}")
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})  # noqa: S310
    with urllib.request.urlopen(req, timeout=timeout) as resp:  # noqa: S310
        return resp.read()


def ensure_sources(cache_dir: Path) -> dict[str, dict[str, Any]]:
    cache_dir.mkdir(parents=True, exist_ok=True)
    meta_path = cache_dir / "sources_meta.json"
    existing = json.loads(meta_path.read_text(encoding="utf-8")) if meta_path.exists() else {}
    existing_files: dict[str, Any] = existing.get("files", {})
    out: dict[str, dict[str, Any]] = {}

    for fname, url in SOURCE_URLS.items():
        path = cache_dir / fname
        if not path.exists():
            ts = dt.datetime.now(dt.UTC).strftime("%Y-%m-%dT%H:%M:%SZ")
            data = fetch_https_bytes(url, timeout=60)
            path.write_bytes(data)
            sha = hashlib.sha256(data).hexdigest()
            out[fname] = {"url": url, "retrieved_at_utc": ts, "bytes": len(data), "sha256": sha}
        else:
            prev = existing_files.get(fname, {})
            ts = prev.get("retrieved_at_utc") or dt.datetime.fromtimestamp(
                path.stat().st_mtime, tz=dt.UTC
            ).strftime("%Y-%m-%dT%H:%M:%SZ")
            out[fname] = {
                "url": url,
                "retrieved_at_utc": ts,
                "bytes": path.stat().st_size,
                "sha256": sha256_file(path),
            }
    meta_path.write_text(json.dumps({"ocd_sha": OCD_COMMIT, "files": out}, indent=2), encoding="utf-8")
    return out


def parse_configured_legistar(repo_root: Path) -> list[dict[str, str]]:
    legistar_ts = (repo_root / "src/lib/civic/legistar.ts").read_text(encoding="utf-8")
    pattern = re.compile(r"\{\s*client:\s*'([^']+)',\s*name:\s*'([^']+)',\s*ocdId:\s*'([^']+)'\s*\}")
    return [
        {"client": m.group(1), "name": m.group(2), "ocd_id": m.group(3)}
        for m in pattern.finditer(legistar_ts)
    ]


def load_ocd_index(ocd_path: Path) -> tuple[dict[str, dict[str, str]], dict[str, list[dict[str, str]]]]:
    by_id: dict[str, dict[str, str]] = {}
    by_geoid: dict[str, list[dict[str, str]]] = {}
    with ocd_path.open(encoding="utf-8-sig", newline="") as fh:
        for row in csv.DictReader(fh):
            by_id[row["id"]] = row
            for col in ("census_geoid", "census_geoid_14", "census_geoid_12"):
                val = (row.get(col) or "").strip()
                if val:
                    by_geoid.setdefault(val, []).append(row)
    return by_id, by_geoid


def pick_ocd_match(
    level: str,
    geoid: str,
    state_abbr: str | None,
    ocd_by_id: dict[str, dict[str, str]],
    ocd_by_geoid: dict[str, list[dict[str, str]]],
) -> tuple[str | None, str, dict[str, str] | None]:
    if geoid in VERIFIED_OCD_FALLBACK_IDS:
        oid = VERIFIED_OCD_FALLBACK_IDS[geoid]
        row = ocd_by_id.get(oid)
        if row:
            method = "federal_root_row" if geoid == "00" else ("dc_district_row" if geoid in {"11", "1150000"} else "exact_ocd_row_verified")
            return oid, method, row

    if level == "state" and state_abbr:
        oid = f"ocd-division/country:us/state:{state_abbr.lower()}"
        row = ocd_by_id.get(oid)
        if row:
            return oid, "state_exact_row", row

    candidates = ocd_by_geoid.get(f"place-{geoid}", [])
    if candidates:
        preferred = next((c for c in candidates if not c.get("sameAs")), candidates[0])
        return preferred["id"], "exact_census_geoid", preferred

    if geoid in CONSOLIDATED_BALANCE_GEOID_MAP:
        concit_geoid, _ = CONSOLIDATED_BALANCE_GEOID_MAP[geoid]
        concit_cands = ocd_by_geoid.get(f"place-{concit_geoid}", [])
        if concit_cands:
            preferred = next((c for c in concit_cands if not c.get("sameAs")), concit_cands[0])
            return preferred["id"], "consolidated_city_geoid", preferred

    return None, "unmatched", None


def add_or_merge_roster(
    store: dict[str, dict[str, Any]],
    record: dict[str, Any],
    cohort: str,
    rank: int | None,
) -> None:
    rid = record["roster_id"]
    if rid not in store:
        record["cohorts"] = [cohort]
        record["rank_within_cohort"] = {cohort: rank} if rank is not None else {}
        store[rid] = record
        return
    existing = store[rid]
    if cohort not in existing["cohorts"]:
        existing["cohorts"].append(cohort)
    if rank is not None:
        existing["rank_within_cohort"][cohort] = rank


def collect_place_counties(sub_path: Path) -> dict[str, list[str]]:
    mapping: dict[str, set[str]] = {}
    with sub_path.open(encoding="latin-1", newline="") as fh:
        for row in csv.DictReader(fh):
            if row["SUMLEV"] == "157" and row["PLACE"] != "00000" and row["COUNTY"] != "000":
                place_geoid = row["STATE"].zfill(2) + row["PLACE"].zfill(5)
                county_geoid = row["STATE"].zfill(2) + row["COUNTY"].zfill(3)
                mapping.setdefault(place_geoid, set()).add(county_geoid)
    return {k: sorted(v) for k, v in mapping.items()}


def _make_county_record(c: dict[str, Any], co_meta: dict[str, Any]) -> dict[str, Any]:
    return {
        "roster_id": f"us-county-{c['geoid']}",
        "level": "county",
        "geoid": c["geoid"],
        "sumlev": "050",
        "raw_name": c["raw_name"],
        "display_name": f"{c['raw_name']}, {c['abbr']}",
        "state_fips": c["st_fips"],
        "state_abbr": c["abbr"],
        "population_2025": c["pop"],
        "population_vintage": "Vintage 2025",
        "population_field": "POPESTIMATE2025",
        "funcstat": "A",
        "exception_note": KNOWN_CONSOLIDATED_OR_INDEPENDENT.get(c["geoid"]),
        "multi_county_geoids": [],
        "source_file": "co-est2025-alldata.csv",
        "source_url": co_meta["url"],
        "retrieved_at_utc": co_meta["retrieved_at_utc"],
        "source_sha256": co_meta["sha256"],
    }


def _make_place_record(
    p: dict[str, Any],
    sub_meta: dict[str, Any],
    place_counties: dict[str, list[str]],
) -> dict[str, Any]:
    note = KNOWN_CONSOLIDATED_OR_INDEPENDENT.get(p["geoid"])
    if p["geoid"] in CONSOLIDATED_BALANCE_GEOID_MAP:
        note = CONSOLIDATED_BALANCE_GEOID_MAP[p["geoid"]][1]
    multi = place_counties.get(p["geoid"], [])
    return {
        "roster_id": f"us-place-{p['geoid']}",
        "level": "municipal",
        "geoid": p["geoid"],
        "sumlev": "162",
        "raw_name": p["raw_name"],
        "display_name": f"{p['raw_name']}, {p['abbr']}",
        "state_fips": p["st_fips"],
        "state_abbr": p["abbr"],
        "population_2025": p["pop"],
        "population_vintage": "Vintage 2025",
        "population_field": "POPESTIMATE2025",
        "funcstat": p["funcstat"],
        "exception_note": note,
        "multi_county_geoids": multi if len(multi) > 1 else [],
        "source_file": "sub-est2025.csv",
        "source_url": sub_meta["url"],
        "retrieved_at_utc": sub_meta["retrieved_at_utc"],
        "source_sha256": sub_meta["sha256"],
    }


def _add_federal_and_states(
    roster: dict[str, dict[str, Any]],
    cache_dir: Path,
    nst_meta: dict[str, Any],
) -> None:
    states: list[tuple[int, str, str]] = []
    with (cache_dir / "NST-EST2025-ALLDATA.csv").open(encoding="latin-1", newline="") as fh:
        for row in csv.DictReader(fh):
            sl = row["SUMLEV"]
            pop = int(row["POPESTIMATE2025"])
            if sl == "010":
                add_or_merge_roster(roster, {
                    "roster_id": "us-federal-00",
                    "level": "federal",
                    "geoid": "00",
                    "sumlev": "010",
                    "raw_name": row["NAME"],
                    "display_name": "United States",
                    "state_fips": None,
                    "state_abbr": None,
                    "population_2025": pop,
                    "population_vintage": "Vintage 2025",
                    "population_field": "POPESTIMATE2025",
                    "funcstat": "A",
                    "exception_note": None,
                    "multi_county_geoids": [],
                    "source_file": "NST-EST2025-ALLDATA.csv",
                    "source_url": nst_meta["url"],
                    "retrieved_at_utc": nst_meta["retrieved_at_utc"],
                    "source_sha256": nst_meta["sha256"],
                }, "federal", 1)
            elif sl == "040" and row["STATE"].zfill(2) in STATE_FIPS_TO_ABBR:
                states.append((pop, row["STATE"].zfill(2), row["NAME"]))

    states.sort(key=lambda x: (-x[0], x[1]))
    for rank, (pop, st_fips, name) in enumerate(states, 1):
        abbr = STATE_FIPS_TO_ABBR[st_fips]
        note = "District of Columbia operates under Home Rule Act with federal Congressional review." if abbr == "DC" else None
        add_or_merge_roster(roster, {
            "roster_id": f"us-state-{st_fips}",
            "level": "state",
            "geoid": st_fips,
            "sumlev": "040",
            "raw_name": name,
            "display_name": name,
            "state_fips": st_fips,
            "state_abbr": abbr,
            "population_2025": pop,
            "population_vintage": "Vintage 2025",
            "population_field": "POPESTIMATE2025",
            "funcstat": "A",
            "exception_note": note,
            "multi_county_geoids": [],
            "source_file": "NST-EST2025-ALLDATA.csv",
            "source_url": nst_meta["url"],
            "retrieved_at_utc": nst_meta["retrieved_at_utc"],
            "source_sha256": nst_meta["sha256"],
        }, "state_50_dc", rank)


def _add_counties(
    roster: dict[str, dict[str, Any]],
    cache_dir: Path,
    co_meta: dict[str, Any],
) -> dict[str, dict[str, Any]]:
    counties: list[dict[str, Any]] = []
    county_by_geoid: dict[str, dict[str, Any]] = {}
    with (cache_dir / "co-est2025-alldata.csv").open(encoding="latin-1", newline="") as fh:
        for row in csv.DictReader(fh):
            if row["SUMLEV"] != "050":
                continue
            st_fips = row["STATE"].zfill(2)
            geoid = st_fips + row["COUNTY"].zfill(3)
            rec = {
                "geoid": geoid,
                "st_fips": st_fips,
                "abbr": STATE_FIPS_TO_ABBR.get(st_fips),
                "raw_name": row["CTYNAME"],
                "st_name": row["STNAME"],
                "pop": int(row["POPESTIMATE2025"]),
            }
            counties.append(rec)
            county_by_geoid[geoid] = rec

    counties.sort(key=lambda r: (-r["pop"], r["geoid"]))
    gt1m_rank = 0
    ca_cty_rank = 0
    for idx, c in enumerate(counties, 1):
        if c["pop"] > 1_000_000:
            gt1m_rank += 1
            add_or_merge_roster(roster, _make_county_record(c, co_meta), "local_county_gt_1m", gt1m_rank)
        if idx <= 50:
            add_or_merge_roster(roster, _make_county_record(c, co_meta), "local_top50_counties", idx)
        if c["st_fips"] == "06":
            ca_cty_rank += 1
            add_or_merge_roster(roster, _make_county_record(c, co_meta), "ca_all_58_counties", ca_cty_rank)
        if c["geoid"] == "15003":
            add_or_merge_roster(roster, _make_county_record(c, co_meta), "local_exception_honolulu", 1)
    return county_by_geoid


def _add_places(
    roster: dict[str, dict[str, Any]],
    cache_dir: Path,
    sub_meta: dict[str, Any],
    place_counties: dict[str, list[str]],
) -> dict[str, dict[str, Any]]:
    places: list[dict[str, Any]] = []
    place_by_geoid: dict[str, dict[str, Any]] = {}
    with (cache_dir / "sub-est2025.csv").open(encoding="latin-1", newline="") as fh:
        for row in csv.DictReader(fh):
            if row["SUMLEV"] != "162":
                continue
            st_fips = row["STATE"].zfill(2)
            geoid = st_fips + row["PLACE"].zfill(5)
            rec = {
                "geoid": geoid,
                "st_fips": st_fips,
                "abbr": STATE_FIPS_TO_ABBR.get(st_fips),
                "raw_name": row["NAME"],
                "funcstat": row["FUNCSTAT"],
                "pop": int(row["POPESTIMATE2025"]),
            }
            places.append(rec)
            place_by_geoid[geoid] = rec

    places.sort(key=lambda r: (-r["pop"], r["geoid"]))
    ca_city_rank = 0
    for idx, p in enumerate(places, 1):
        if idx <= 50:
            add_or_merge_roster(roster, _make_place_record(p, sub_meta, place_counties), "local_top50_places", idx)
        if p["st_fips"] == "06" and p["pop"] > 100_000:
            ca_city_rank += 1
            add_or_merge_roster(roster, _make_place_record(p, sub_meta, place_counties), "ca_cities_gt_100k", ca_city_rank)
    return place_by_geoid


def _add_configured_legistar(
    roster: dict[str, dict[str, Any]],
    configured_legistar: list[dict[str, str]],
    ocd_by_id: dict[str, dict[str, str]],
    county_by_geoid: dict[str, dict[str, Any]],
    place_by_geoid: dict[str, dict[str, Any]],
    co_meta: dict[str, Any],
    sub_meta: dict[str, Any],
    place_counties: dict[str, list[str]],
) -> None:
    override_geoid = {"louisville": "2148006", "nashville": "4752006", "miamidade": "12086"}
    for cfg in configured_legistar:
        ocd_row = ocd_by_id.get(cfg["ocd_id"])
        raw_cg = (ocd_row.get("census_geoid") if ocd_row else "") or ""
        geoid = override_geoid.get(cfg["client"], raw_cg.removeprefix("place-") if raw_cg.startswith("place-") else "")
        if "/county:" in cfg["ocd_id"] and geoid in county_by_geoid:
            add_or_merge_roster(roster, _make_county_record(county_by_geoid[geoid], co_meta), "existing_configured_legistar", None)
        elif "/place:" in cfg["ocd_id"] and geoid in place_by_geoid:
            add_or_merge_roster(roster, _make_place_record(place_by_geoid[geoid], sub_meta, place_counties), "existing_configured_legistar", None)


def build_roster_records(
    cache_dir: Path,
    src_meta: dict[str, dict[str, Any]],
    configured_legistar: list[dict[str, str]],
    ocd_by_id: dict[str, dict[str, str]],
    _ocd_by_geoid: dict[str, list[dict[str, str]]],
) -> list[dict[str, Any]]:
    roster: dict[str, dict[str, Any]] = {}
    _add_federal_and_states(roster, cache_dir, src_meta["NST-EST2025-ALLDATA.csv"])
    county_by_geoid = _add_counties(roster, cache_dir, src_meta["co-est2025-alldata.csv"])
    place_counties = collect_place_counties(cache_dir / "sub-est2025.csv")
    place_by_geoid = _add_places(roster, cache_dir, src_meta["sub-est2025.csv"], place_counties)
    _add_configured_legistar(
        roster, configured_legistar, ocd_by_id, county_by_geoid, place_by_geoid,
        src_meta["co-est2025-alldata.csv"], src_meta["sub-est2025.csv"], place_counties,
    )
    level_order = {"federal": 0, "state": 1, "county": 2, "municipal": 3}
    return sorted(roster.values(), key=lambda r: (level_order[r["level"]], -r["population_2025"], r["geoid"]))


def build_crosswalk(
    roster_rows: list[dict[str, Any]],
    configured_legistar: list[dict[str, str]],
    ocd_by_id: dict[str, dict[str, str]],
    ocd_by_geoid: dict[str, list[dict[str, str]]],
) -> list[dict[str, Any]]:
    cfg_by_ocd: dict[str, list[str]] = {
        "ocd-division/country:us": ["congress-gov"],
        "ocd-division/country:us/state:ca": ["openstates-ca"],
    }
    for cfg in configured_legistar:
        canonical_ocd = (
            "ocd-division/country:us/state:fl/county:miami-dade"
            if cfg["client"] == "miamidade"
            else cfg["ocd_id"]
        )
        cfg_by_ocd.setdefault(canonical_ocd, []).append(f"legistar-{cfg['client']}")

    crosswalk: list[dict[str, Any]] = []
    for row in roster_rows:
        oid, method, ocd_row = pick_ocd_match(
            row["level"], row["geoid"], row["state_abbr"], ocd_by_id, ocd_by_geoid
        )
        slugs = sorted(set(cfg_by_ocd.get(oid or "", [])))
        overlap_parts: list[str] = []
        if row["multi_county_geoids"]:
            overlap_parts.append(f"Spans {len(row['multi_county_geoids'])} counties: {','.join(row['multi_county_geoids'])}.")
        if row["exception_note"]:
            overlap_parts.append(row["exception_note"])
        if row["geoid"] == "12086":
            overlap_parts.append(
                "Repo mismatch: src/lib/civic/legistar.ts configures county:miami_dade (underscore), "
                "which does not exist in OCD; verified canonical ID is county:miami-dade (hyphen)."
            )
        status = "mapped_configured_retest" if slugs else "unmapped_pending_audit"
        crosswalk.append({
            "crosswalk_id": f"xw-{row['roster_id']}",
            "roster_id": row["roster_id"],
            "geoid": row["geoid"],
            "ocd_id": oid,
            "ocd_match_method": method,
            "ocd_repo_commit": OCD_COMMIT,
            "ocd_row_name": ocd_row["name"] if ocd_row else None,
            "ocd_census_geoid": (ocd_row.get("census_geoid") or None) if ocd_row else None,
            "body_ids": [],
            "configured_source_slugs": slugs,
            "mapping_status": status,
            "effective_from": "2025-07-01",
            "overlap_note": " ".join(overlap_parts) if overlap_parts else None,
        })
    return crosswalk


def write_jsonl(path: Path, rows: list[dict[str, Any]]) -> None:
    with path.open("w", encoding="utf-8") as fh:
        for row in rows:
            fh.write(json.dumps(row, ensure_ascii=False) + "\n")


def main() -> int:
    parser = argparse.ArgumentParser(description="Build UTP Legislative Atlas roster and OCD crosswalk.")
    parser.add_argument("--repo-root", type=Path, default=Path(__file__).resolve().parents[6])
    parser.add_argument("--out-dir", type=Path, default=Path(__file__).resolve().parents[1])
    parser.add_argument("--cache-dir", type=Path, default=Path(tempfile.gettempdir()) / "utp-atlas-cache")
    args = parser.parse_args()

    src_meta = ensure_sources(args.cache_dir)
    configured = parse_configured_legistar(args.repo_root)
    ocd_by_id, ocd_by_geoid = load_ocd_index(args.cache_dir / "ocd-country-us.csv")
    roster_rows = build_roster_records(args.cache_dir, src_meta, configured, ocd_by_id, ocd_by_geoid)
    crosswalk_rows = build_crosswalk(roster_rows, configured, ocd_by_id, ocd_by_geoid)

    write_jsonl(args.out_dir / "roster.jsonl", roster_rows)
    write_jsonl(args.out_dir / "crosswalk.jsonl", crosswalk_rows)

    unmatched = [x for x in crosswalk_rows if x["ocd_id"] is None]
    configured_matched = sum(len(x["configured_source_slugs"]) for x in crosswalk_rows)
    print(f"Wrote {len(roster_rows)} roster rows and {len(crosswalk_rows)} crosswalk rows.")
    print(f"Unmatched OCD rows: {len(unmatched)}; configured source slugs mapped: {configured_matched}")
    if unmatched:
        for u in unmatched[:10]:
            print("  UNMATCHED:", u["roster_id"], u["geoid"])
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
