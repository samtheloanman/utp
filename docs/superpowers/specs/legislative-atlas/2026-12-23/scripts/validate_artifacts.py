#!/usr/bin/env python3
"""Strict validator for UTP Legislative Atlas research artifacts.

Validates every JSONL file against schemas/*.schema.json using Python stdlib,
checks foreign keys, duplicate identities, unmatched roster entries,
conflicting crosswalk mappings, token/secret leakage, and SHA256SUMS.
Exits 0 only when zero validation errors remain.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
from pathlib import Path
from typing import Any

SECRET_RE = re.compile(
    r"(api_key=|apikey=|token=|secret=|authorization:|bearer\s+[a-z0-9._-]{8,}|ghp_[a-zA-Z0-9]+|sk-[a-zA-Z0-9]+)",
    re.I,
)

JSONL_SCHEMA_MAP = [
    ("roster.jsonl", "roster.schema.json", "roster_id"),
    ("crosswalk.jsonl", "crosswalk.schema.json", "crosswalk_id"),
    ("bodies.jsonl", "bodies.schema.json", "body_id"),
    ("endpoints.jsonl", "endpoints.schema.json", "endpoint_id"),
    ("probes.jsonl", "probes.schema.json", "probe_id"),
    ("status-rules.jsonl", "status-rules.schema.json", "rule_id"),
    ("gaps.jsonl", "gaps.schema.json", "gap_id"),
]


def type_matches(value: Any, expected: str) -> bool:
    if expected == "null":
        return value is None
    if expected == "boolean":
        return isinstance(value, bool)
    if expected == "integer":
        return isinstance(value, int) and not isinstance(value, bool)
    if expected == "number":
        return isinstance(value, (int, float)) and not isinstance(value, bool)
    if expected == "string":
        return isinstance(value, str)
    if expected == "array":
        return isinstance(value, list)
    if expected == "object":
        return isinstance(value, dict)
    return False


def _validate_string(value: str, schema: dict[str, Any], path: str, errors: list[str]) -> None:
    if "minLength" in schema and len(value) < schema["minLength"]:
        errors.append(f"{path}: length {len(value)} < minLength {schema['minLength']}")
    if "pattern" in schema and not re.search(schema["pattern"], value):
        errors.append(f"{path}: {value!r} fails pattern {schema['pattern']!r}")


def _validate_int(value: int, schema: dict[str, Any], path: str, errors: list[str]) -> None:
    if "minimum" in schema and value < schema["minimum"]:
        errors.append(f"{path}: {value} < minimum {schema['minimum']}")
    if "maximum" in schema and value > schema["maximum"]:
        errors.append(f"{path}: {value} > maximum {schema['maximum']}")


def _validate_list(value: list[Any], schema: dict[str, Any], path: str, errors: list[str]) -> None:
    if "minItems" in schema and len(value) < schema["minItems"]:
        errors.append(f"{path}: len {len(value)} < minItems {schema['minItems']}")
    item_schema = schema.get("items")
    if isinstance(item_schema, dict):
        for idx, item in enumerate(value):
            validate_value(item, item_schema, f"{path}[{idx}]", errors)


def _validate_dict(value: dict[str, Any], schema: dict[str, Any], path: str, errors: list[str]) -> None:
    props = schema.get("properties", {})
    for req_key in schema.get("required", []):
        if req_key not in value:
            errors.append(f"{path}: missing required key {req_key!r}")
    if schema.get("additionalProperties") is False:
        extra = set(value.keys()) - set(props.keys())
        if extra:
            errors.append(f"{path}: unexpected keys {sorted(extra)}")
    for k, sub_schema in props.items():
        if k in value:
            validate_value(value[k], sub_schema, f"{path}.{k}", errors)


def validate_value(value: Any, schema: dict[str, Any], path: str, errors: list[str]) -> None:
    expected_type = schema.get("type")
    if isinstance(expected_type, list) and not any(type_matches(value, t) for t in expected_type):
        errors.append(f"{path}: type {type(value).__name__} not in {expected_type}")
        return
    if isinstance(expected_type, str) and not type_matches(value, expected_type):
        errors.append(f"{path}: expected {expected_type}, got {type(value).__name__}")
        return

    if "const" in schema and value != schema["const"]:
        errors.append(f"{path}: expected const {schema['const']!r}, got {value!r}")
    if "enum" in schema and value not in schema["enum"]:
        errors.append(f"{path}: {value!r} not in enum {schema['enum']}")

    if isinstance(value, str):
        _validate_string(value, schema, path, errors)
    elif isinstance(value, int) and not isinstance(value, bool):
        _validate_int(value, schema, path, errors)
    elif isinstance(value, list):
        _validate_list(value, schema, path, errors)
    elif isinstance(value, dict):
        _validate_dict(value, schema, path, errors)


def load_and_validate_jsonl(
    out_dir: Path,
    fname: str,
    schema_name: str,
    id_field: str,
    errors: list[str],
) -> list[dict[str, Any]]:
    data_path = out_dir / fname
    schema_path = out_dir / "schemas" / schema_name
    if not data_path.exists():
        errors.append(f"Missing required artifact: {fname}")
        return []
    if not schema_path.exists():
        errors.append(f"Missing required schema: schemas/{schema_name}")
        return []

    schema = json.loads(schema_path.read_text(encoding="utf-8"))
    rows: list[dict[str, Any]] = []
    seen_ids: set[str] = set()

    with data_path.open(encoding="utf-8") as fh:
        for lineno, raw_line in enumerate(fh, 1):
            if not raw_line.strip():
                continue
            if SECRET_RE.search(raw_line):
                errors.append(f"{fname}:{lineno}: potential secret/token string detected")
            try:
                obj = json.loads(raw_line)
            except json.JSONDecodeError as exc:
                errors.append(f"{fname}:{lineno}: invalid JSON: {exc}")
                continue
            validate_value(obj, schema, f"{fname}:{lineno}", errors)
            rid = obj.get(id_field)
            if isinstance(rid, str):
                if rid in seen_ids:
                    errors.append(f"{fname}:{lineno}: duplicate {id_field}={rid!r}")
                seen_ids.add(rid)
            rows.append(obj)
    return rows


def _check_roster_uniqueness(roster_rows: list[dict[str, Any]], errors: list[str]) -> None:
    seen_level_geoid: set[tuple[str, str]] = set()
    for r in roster_rows:
        key = (r["level"], r["geoid"])
        if key in seen_level_geoid:
            errors.append(f"roster.jsonl: duplicate (level, geoid)={key}")
        seen_level_geoid.add(key)


def _check_crosswalk_fks(
    roster_rows: list[dict[str, Any]],
    crosswalk_rows: list[dict[str, Any]],
    body_ids: set[str],
    errors: list[str],
) -> None:
    _check_roster_uniqueness(roster_rows, errors)
    roster_by_id = {r["roster_id"]: r for r in roster_rows}

    xw_roster_ids: set[str] = set()
    ocd_by_level: dict[tuple[str, str], str] = {}
    for xw in crosswalk_rows:
        rid = xw["roster_id"]
        if rid not in roster_by_id:
            errors.append(f"crosswalk.jsonl: unknown roster_id={rid}")
            continue
        if rid in xw_roster_ids:
            errors.append(f"crosswalk.jsonl: duplicate mapping for roster_id={rid}")
        xw_roster_ids.add(rid)
        if xw["ocd_id"] is None:
            errors.append(f"crosswalk.jsonl: unmatched ocd_id for {rid}")
        else:
            pair = (roster_by_id[rid]["level"], xw["ocd_id"])
            if pair in ocd_by_level and ocd_by_level[pair] != rid:
                errors.append(f"crosswalk.jsonl: conflicting OCD mapping {pair} -> {ocd_by_level[pair]} vs {rid}")
            ocd_by_level[pair] = rid
        for bid in xw["body_ids"]:
            if bid not in body_ids:
                errors.append(f"crosswalk.jsonl: {xw['crosswalk_id']} references unknown body_id={bid}")

    missing_xw = set(roster_by_id) - xw_roster_ids
    if missing_xw:
        errors.append(f"crosswalk.jsonl: {len(missing_xw)} roster rows missing crosswalk (sample: {sorted(missing_xw)[:5]})")


def _check_endpoints_and_probes(
    endpoints: list[dict[str, Any]],
    probes: list[dict[str, Any]],
    body_ids: set[str],
    errors: list[str],
) -> None:
    endpoint_ids = {e["endpoint_id"] for e in endpoints}
    probe_ids = {p["probe_id"] for p in probes}
    for ep in endpoints:
        for bid in ep["body_ids"]:
            if bid not in body_ids:
                errors.append(f"endpoints.jsonl: {ep['endpoint_id']} references unknown body_id={bid}")
        if ep["latest_probe_id"] not in probe_ids:
            errors.append(f"endpoints.jsonl: {ep['endpoint_id']} references unknown latest_probe_id={ep['latest_probe_id']}")
        null_reasons = ep.get("null_reasons", {})
        for k, v in ep.items():
            if v is None and k not in null_reasons:
                errors.append(f"endpoints.jsonl: {ep['endpoint_id']} has null {k!r} without null_reasons entry")
    for p in probes:
        if p["endpoint_id"] not in endpoint_ids:
            errors.append(f"probes.jsonl: {p['probe_id']} references unknown endpoint_id={p['endpoint_id']}")


def _check_gaps_fks(
    gaps: list[dict[str, Any]],
    crosswalk: list[dict[str, Any]],
    roster_ids: set[str],
    endpoint_ids: set[str],
    errors: list[str],
) -> None:
    unmapped_gaps: set[str] = set()
    for g in gaps:
        if g["roster_id"] is not None and g["roster_id"] not in roster_ids:
            errors.append(f"gaps.jsonl: {g['gap_id']} references unknown roster_id={g['roster_id']}")
        if g["endpoint_id"] is not None and g["endpoint_id"] not in endpoint_ids:
            errors.append(f"gaps.jsonl: {g['gap_id']} references unknown endpoint_id={g['endpoint_id']}")
        if g["category"] == "unmapped_roster_jurisdiction" and g["roster_id"]:
            unmapped_gaps.add(g["roster_id"])
    unmapped_xw = {xw["roster_id"] for xw in crosswalk if not xw["body_ids"]}
    missing_gap_rows = unmapped_xw - unmapped_gaps
    if missing_gap_rows:
        errors.append(f"gaps.jsonl: {len(missing_gap_rows)} unmapped roster rows lack individual gap records")


def check_foreign_keys_and_invariants(
    tables: dict[str, list[dict[str, Any]]],
    errors: list[str],
) -> None:
    roster_ids = {r["roster_id"] for r in tables["roster.jsonl"]}
    body_ids = {b["body_id"] for b in tables["bodies.jsonl"]}
    endpoint_ids = {e["endpoint_id"] for e in tables["endpoints.jsonl"]}
    _check_crosswalk_fks(tables["roster.jsonl"], tables["crosswalk.jsonl"], body_ids, errors)
    for b in tables["bodies.jsonl"]:
        if b["roster_id"] not in roster_ids:
            errors.append(f"bodies.jsonl: {b['body_id']} references unknown roster_id={b['roster_id']}")
    _check_endpoints_and_probes(tables["endpoints.jsonl"], tables["probes.jsonl"], body_ids, errors)
    _check_gaps_fks(tables["gaps.jsonl"], tables["crosswalk.jsonl"], roster_ids, endpoint_ids, errors)


def check_sha256sums(out_dir: Path, errors: list[str]) -> None:
    sums_path = out_dir / "SHA256SUMS.txt"
    if not sums_path.exists():
        errors.append("Missing SHA256SUMS.txt")
        return
    for lineno, line in enumerate(sums_path.read_text(encoding="utf-8").splitlines(), 1):
        if not line.strip():
            continue
        parts = line.split("  ", 1)
        if len(parts) != 2:
            errors.append(f"SHA256SUMS.txt:{lineno}: malformed line")
            continue
        expected, rel_path = parts
        target = out_dir / rel_path
        if not target.exists():
            errors.append(f"SHA256SUMS.txt:{lineno}: missing file {rel_path}")
            continue
        actual = hashlib.sha256(target.read_bytes()).hexdigest()
        if actual != expected:
            errors.append(f"SHA256SUMS.txt:{lineno}: checksum mismatch for {rel_path}")


def main() -> int:
    parser = argparse.ArgumentParser(description="Validate UTP Legislative Atlas artifacts.")
    parser.add_argument("--out-dir", type=Path, default=Path(__file__).resolve().parents[1])
    parser.add_argument("--skip-checksums", action="store_true")
    args = parser.parse_args()

    errors: list[str] = []
    tables: dict[str, list[dict[str, Any]]] = {}
    for fname, schema_name, id_field in JSONL_SCHEMA_MAP:
        tables[fname] = load_and_validate_jsonl(args.out_dir, fname, schema_name, id_field, errors)

    check_foreign_keys_and_invariants(tables, errors)
    if not args.skip_checksums:
        check_sha256sums(args.out_dir, errors)

    if errors:
        print(f"[validate_artifacts] FAIL ({len(errors)} error(s)):", file=sys.stderr)
        for err in errors[:50]:
            print(f"  - {err}", file=sys.stderr)
        return 1

    counts = {k: len(v) for k, v in tables.items()}
    print(f"[validate_artifacts] PASS: {counts}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
