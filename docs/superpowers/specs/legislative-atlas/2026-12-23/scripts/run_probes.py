#!/usr/bin/env python3
"""Bounded, polite public HTTP probe runner for UTP Legislative Atlas census.

Re-tests all 33 configured Legistar clients from src/lib/civic/legistar.ts plus
official Federal, State, and verified priority local endpoints. Emits
bodies.jsonl, endpoints.jsonl, probes.jsonl, status-rules.jsonl, gaps.jsonl,
updates crosswalk.jsonl body_ids, and writes sanitized public fixtures.
"""

from __future__ import annotations

import argparse
import datetime as dt
import hashlib
import json
import re
import time
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

USER_AGENT = "UnitingThePeople/1.0"
TIMEOUT_S = 12
POLITE_DELAY_S = 0.08
STALE_CUTOFF_DAYS = 180
RUN_DATE = dt.date(2026, 12, 23)

LOGIN_HTML_RE = re.compile(
    r"(<input[^>]+type=[\"']password[\"']|sign\s+in|log\s+in\s+to|access\s+denied|cloudflare|captcha)",
    re.I,
)

STATE_TZ: dict[str, str] = {
    "AZ": "America/Phoenix", "CA": "America/Los_Angeles", "CO": "America/Denver",
    "DC": "America/New_York", "FL": "America/New_York", "HI": "Pacific/Honolulu",
    "IL": "America/Chicago", "KY": "America/New_York", "MA": "America/New_York",
    "MD": "America/New_York", "MI": "America/Detroit", "MO": "America/Chicago",
    "NC": "America/New_York", "NY": "America/New_York", "OH": "America/New_York",
    "PA": "America/New_York", "TN": "America/Chicago", "TX": "America/Chicago",
    "WA": "America/Los_Angeles", "WI": "America/Chicago",
}


def utc_now_iso() -> str:
    return dt.datetime.now(dt.UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def read_jsonl(path: Path) -> list[dict[str, Any]]:
    with path.open(encoding="utf-8") as fh:
        return [json.loads(line) for line in fh if line.strip()]


def write_jsonl(path: Path, rows: list[dict[str, Any]]) -> None:
    with path.open("w", encoding="utf-8") as fh:
        for row in rows:
            fh.write(json.dumps(row, ensure_ascii=False) + "\n")


def parse_configured_legistar(repo_root: Path) -> tuple[list[dict[str, str]], set[str]]:
    legistar_ts = (repo_root / "src/lib/civic/legistar.ts").read_text(encoding="utf-8")
    freshness_ts = (repo_root / "src/lib/civic/freshness.ts").read_text(encoding="utf-8")
    pat = re.compile(r"\{\s*client:\s*'([^']+)',\s*name:\s*'([^']+)',\s*ocdId:\s*'([^']+)'\s*\}")
    clients = [{"client": m.group(1), "name": m.group(2), "ocd_id": m.group(3)} for m in pat.finditer(legistar_ts)]
    frozen = set(re.findall(r"'([a-z0-9_-]+)'", freshness_ts.split("FROZEN_LEGISTAR_CLIENTS")[1].split("]);")[0]))
    return clients, frozen


def bounded_get(url: str, accept: str = "application/json", max_bytes: int = 262_144) -> dict[str, Any]:
    if not url.startswith("https://"):
        raise ValueError(f"Refusing non-HTTPS URL: {url}")
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT, "Accept": accept})  # noqa: S310
    ts = utc_now_iso()
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT_S) as resp:  # noqa: S310
            raw = resp.read(max_bytes)
            return {
                "attempted_at_utc": ts,
                "final_url": resp.geturl(),
                "http_status": resp.status,
                "transport_error": None,
                "content_type": resp.headers.get("Content-Type"),
                "retry_after": resp.headers.get("Retry-After"),
                "body": raw,
                "digest": hashlib.sha256(raw).hexdigest(),
            }
    except urllib.error.HTTPError as exc:
        raw = exc.read(65_536) if exc.fp else b""
        return {
            "attempted_at_utc": ts,
            "final_url": exc.geturl() or url,
            "http_status": exc.code,
            "transport_error": None,
            "content_type": exc.headers.get("Content-Type") if exc.headers else None,
            "retry_after": exc.headers.get("Retry-After") if exc.headers else None,
            "body": raw,
            "digest": hashlib.sha256(raw).hexdigest() if raw else None,
        }
    except Exception as exc:
        return {
            "attempted_at_utc": ts,
            "final_url": None,
            "http_status": None,
            "transport_error": f"{type(exc).__name__}: {str(exc)[:180]}",
            "content_type": None,
            "retry_after": None,
            "body": b"",
            "digest": None,
        }


def max_iso_day(values: list[str | None]) -> str | None:
    days: list[str] = []
    for val in values:
        if not val or not isinstance(val, str):
            continue
        m = re.match(r"^(\d{4}-\d{2}-\d{2})", val.strip())
        if m and "1900-01-01" <= m.group(1) <= "2030-12-31":
            days.append(m.group(1))
    return max(days) if days else None


def is_stale_date(iso_day: str | None) -> bool:
    if not iso_day:
        return False
    try:
        parsed = dt.date.fromisoformat(iso_day[:10])
    except ValueError:
        return False
    return (RUN_DATE - parsed).days > STALE_CUTOFF_DAYS


def classify_http_failure(status: int | None, transport_error: str | None) -> tuple[str, str]:
    if transport_error:
        low = transport_error.lower()
        return ("timeout" if "timed out" in low or "timeout" in low else "http_error"), transport_error
    if status in (401, 403):
        return "auth_needed", f"HTTP {status} (authentication or token required)"
    if status == 404:
        return "no_evidence_found", "HTTP 404 Not Found"
    if status == 429:
        return "blocked", "HTTP 429 Too Many Requests"
    return "http_error", f"HTTP {status}"


def _populate_legistar_fields(
    probe: dict[str, Any],
    client: str,
    cap: str,
    parsed: list[dict[str, Any]],
) -> None:
    first = parsed[0]
    if cap == "bills_list":
        mid = first.get("MatterId")
        mguid = first.get("MatterGuid") or ""
        probe["sample_external_id"] = f"legistar-{client}-{mid}"
        probe["sample_detail_url"] = f"https://{client}.legistar.com/LegislationDetail.aspx?ID={mid}&GUID={mguid}"
        probe["newest_modified_at"] = max_iso_day([r.get("MatterLastModifiedUtc") for r in parsed])
        probe["newest_action_at"] = max_iso_day([
            d for r in parsed for d in (r.get("MatterEnactmentDate"), r.get("MatterPassedDate"), r.get("MatterIntroDate"), r.get("MatterAgendaDate"))
        ])
    elif cap == "bodies":
        probe["sample_external_id"] = f"legistar-{client}-body-{first.get('BodyId')}"
        probe["newest_modified_at"] = max_iso_day([r.get("BodyLastModifiedUtc") for r in parsed])
    elif cap == "events_calendar":
        probe["sample_external_id"] = f"legistar-{client}-event-{first.get('EventId')}"
        probe["sample_detail_url"] = first.get("EventInSiteURL") or f"https://{client}.legistar.com/Calendar.aspx"
        probe["newest_action_at"] = max_iso_day([r.get("EventDate") for r in parsed])
        probe["newest_modified_at"] = max_iso_day([r.get("EventLastModifiedUtc") for r in parsed])


def analyze_legistar_response(
    client: str,
    cap: str,
    res: dict[str, Any],
    endpoint_id: str,
    req_url: str,
) -> tuple[dict[str, Any], list[dict[str, Any]] | None]:
    status = res["http_status"]
    body_text = res["body"].decode("utf-8", errors="replace")
    probe: dict[str, Any] = {
        "probe_id": f"prb-{endpoint_id}-20261223",
        "endpoint_id": endpoint_id,
        "attempted_at_utc": res["attempted_at_utc"],
        "sanitized_request": f"GET {req_url}",
        "final_url": res["final_url"],
        "http_status": status,
        "transport_error": res["transport_error"],
        "content_type": res["content_type"],
        "parse_result": "not_parsed",
        "identity_evidence_url": f"https://{client}.legistar.com/Legislation.aspx",
        "sample_external_id": None,
        "sample_detail_url": None,
        "record_count": None,
        "newest_action_at": None,
        "newest_modified_at": None,
        "completeness": "none",
        "outcome": "http_error",
        "error_reason": None,
        "evidence_digest": res["digest"],
        "retry_after": res["retry_after"],
    }

    if status != 200 or res["transport_error"]:
        outcome, reason = classify_http_failure(status, res["transport_error"])
        if status == 403 and "legistar" in req_url:
            reason = f"HTTP 403 from Legistar WebAPI ({body_text[:100].strip() or 'access restricted'})"
        probe["outcome"] = outcome
        probe["error_reason"] = reason
        return probe, None

    if "html" in (res["content_type"] or "").lower() and LOGIN_HTML_RE.search(body_text):
        probe["parse_result"] = "login_page_detected"
        probe["outcome"] = "auth_needed"
        probe["error_reason"] = "HTTP 200 returned HTML login/access-denied page"
        return probe, None

    try:
        parsed = json.loads(body_text)
    except json.JSONDecodeError as exc:
        probe["parse_result"] = "parse_error"
        probe["error_reason"] = f"JSON decode error: {exc}"
        return probe, None

    if not isinstance(parsed, list):
        probe["parse_result"] = "valid_json_object"
        probe["error_reason"] = "Expected JSON array from Legistar OData endpoint"
        return probe, None

    probe["record_count"] = len(parsed)
    if not parsed:
        probe["parse_result"] = "empty_array"
        probe["completeness"] = "empty_valid"
        probe["outcome"] = "verified_stale_archived"
        probe["error_reason"] = "Empty array returned for top recent query"
        return probe, parsed

    probe["parse_result"] = "valid_json_array"
    _populate_legistar_fields(probe, client, cap, parsed)
    fresh_ref = probe["newest_modified_at"] or probe["newest_action_at"]
    if cap in ("bills_list", "events_calendar") and is_stale_date(fresh_ref):
        probe["completeness"] = "partial_stale"
        probe["outcome"] = "verified_stale_archived"
        probe["error_reason"] = f"Newest {cap} activity ({fresh_ref}) is > {STALE_CUTOFF_DAYS} days old"
    else:
        probe["completeness"] = "bounded_sample"
        probe["outcome"] = "verified_live"
    return probe, parsed


def make_endpoint_row(
    *,
    endpoint_id: str,
    source_id: str,
    body_ids: list[str],
    jurisdiction_ids: list[str],
    sessions: list[str],
    capability: str,
    publisher: str,
    platform: str,
    method: str,
    url_template: str,
    portal_url: str | None,
    clerk_url: str | None,
    docs_url: str | None,
    auth_mode: str,
    response_format: str,
    pagination: str | None,
    incremental_field: str | None,
    timezone: str | None,
    history_start: str | None,
    reuse_terms_url: str | None,
    access_mode: str,
    permitted_uses: list[str],
    unresolved_uses: list[str],
    latest_probe_id: str,
    null_reasons: dict[str, str],
) -> dict[str, Any]:
    return {
        "endpoint_id": endpoint_id,
        "source_id": source_id,
        "body_ids": body_ids,
        "jurisdiction_ids": jurisdiction_ids,
        "sessions": sessions,
        "capability": capability,
        "publisher": publisher,
        "platform": platform,
        "method": method,
        "url_template": url_template,
        "portal_url": portal_url,
        "clerk_url": clerk_url,
        "docs_url": docs_url,
        "auth_mode": auth_mode,
        "response_format": response_format,
        "pagination": pagination,
        "incremental_field": incremental_field,
        "timezone": timezone,
        "history_start": history_start,
        "reuse_terms_url": reuse_terms_url,
        "access_mode": access_mode,
        "permitted_uses": permitted_uses,
        "unresolved_uses": unresolved_uses,
        "latest_probe_id": latest_probe_id,
        "null_reasons": null_reasons,
    }


def _probe_federal_sources(
    bodies: list[dict[str, Any]],
    endpoints: list[dict[str, Any]],
    probes: list[dict[str, Any]],
    fixtures_dir: Path,
) -> None:
    # Bodies: US Congress, Federal Register (adjacent), CA Legislature, NY Legislature
    bodies.extend([
        {
            "body_id": "body-us-congress",
            "roster_id": "us-federal-00",
            "ocd_id": "ocd-division/country:us",
            "name": "United States Congress (House & Senate)",
            "level": "federal",
            "chamber_structure": "bicameral",
            "authority_url": "https://www.congress.gov/",
            "clerk_url": "https://clerk.house.gov/",
            "timezone": "America/New_York",
            "platform": "congress-gov-api+govinfo-bulk",
            "configured_in_utp": True,
            "utp_source_slug": "congress-gov",
            "verification_status": "verified_live",
            "notes": "GovInfo bulk BILLSTATUS/BILLS verified publicly; Congress.gov API v3 requires api.data.gov key (not present in read-only run env).",
        },
        {
            "body_id": "body-us-federal-register",
            "roster_id": "us-federal-00",
            "ocd_id": "ocd-division/country:us",
            "name": "Office of the Federal Register (Adjacent Rulemaking)",
            "level": "federal",
            "chamber_structure": "executive_rulemaking",
            "authority_url": "https://www.federalregister.gov/",
            "clerk_url": "https://www.archives.gov/federal-register",
            "timezone": "America/New_York",
            "platform": "federalregister-api-v1",
            "configured_in_utp": False,
            "utp_source_slug": None,
            "verification_status": "verified_live",
            "notes": "Adjacent executive rulemaking feed per PLAN.md Section 4; kept strictly separate from legislative bill counts.",
        },
        {
            "body_id": "body-us-ca-legislature",
            "roster_id": "us-state-06",
            "ocd_id": "ocd-division/country:us/state:ca",
            "name": "California State Legislature (Assembly & Senate)",
            "level": "state",
            "chamber_structure": "bicameral",
            "authority_url": "https://leginfo.legislature.ca.gov/",
            "clerk_url": "https://clerk.assembly.ca.gov/",
            "timezone": "America/Los_Angeles",
            "platform": "ca-leginfo-pubinfo+openstates-v3",
            "configured_in_utp": True,
            "utp_source_slug": "openstates-ca",
            "verification_status": "verified_live",
            "notes": "Official CA LegInfo downloadable database & portal verified live; Open States v3 configured in repo but blocked without OPENSTATES_API_KEY.",
        },
        {
            "body_id": "body-us-ny-legislature",
            "roster_id": "us-state-36",
            "ocd_id": "ocd-division/country:us/state:ny",
            "name": "New York State Legislature",
            "level": "state",
            "chamber_structure": "bicameral",
            "authority_url": "https://legislation.nysenate.gov/",
            "clerk_url": "https://www.nysenate.gov/",
            "timezone": "America/New_York",
            "platform": "ny-open-legislation-v3",
            "configured_in_utp": False,
            "utp_source_slug": None,
            "verification_status": "verified_auth_gated",
            "notes": "NY Open Legislation v3 API requires free API key; documented public API.",
        },
    ])

    # 1. Congress.gov v3 (unauthenticated probe)
    ep_id = "ep-congress-bills"
    url = "https://api.congress.gov/v3/bill?format=json&limit=3"
    res = bounded_get(url)
    outcome, err = classify_http_failure(res["http_status"], res["transport_error"])
    probes.append({
        "probe_id": f"prb-{ep_id}-20261223",
        "endpoint_id": ep_id,
        "attempted_at_utc": res["attempted_at_utc"],
        "sanitized_request": f"GET {url}",
        "final_url": res["final_url"],
        "http_status": res["http_status"],
        "transport_error": res["transport_error"],
        "content_type": res["content_type"],
        "parse_result": "valid_json_object" if res["body"].startswith(b"{") else "not_parsed",
        "identity_evidence_url": "https://api.congress.gov/",
        "sample_external_id": None,
        "sample_detail_url": None,
        "record_count": None,
        "newest_action_at": None,
        "newest_modified_at": None,
        "completeness": "none",
        "outcome": outcome,
        "error_reason": err + " (CONGRESS_API_KEY not configured in read-only census environment)",
        "evidence_digest": res["digest"],
        "retry_after": res["retry_after"],
    })
    endpoints.append(make_endpoint_row(
        endpoint_id=ep_id,
        source_id="congress-gov",
        body_ids=["body-us-congress"],
        jurisdiction_ids=["ocd-division/country:us"],
        sessions=["119th Congress (2025-2026)", "120th Congress (2027-2028 pending)"],
        capability="bills_list",
        publisher="Library of Congress",
        platform="congress-gov-api-v3",
        method="GET",
        url_template="https://api.congress.gov/v3/bill/{congress}?format=json&limit={limit}&offset={offset}&sort=updateDate+desc",
        portal_url="https://www.congress.gov/",
        clerk_url="https://clerk.house.gov/",
        docs_url="https://github.com/LibraryOfCongress/api.congress.gov",
        auth_mode="api_key_header",
        response_format="application/json",
        pagination="offset+limit (max 250)",
        incremental_field="updateDate (updateDateIncludingText upcoming Jan 2027)",
        timezone="America/New_York",
        history_start="93rd Congress (1973)",
        reuse_terms_url="https://www.loc.gov/legal/#copyright-and-other-restrictions",
        access_mode="download",
        permitted_uses=["cache_metadata", "cache_text", "index_search", "quote_with_citation", "redistribute_us_gov_works"],
        unresolved_uses=["third_party_crs_attached_works_if_any"],
        latest_probe_id=f"prb-{ep_id}-20261223",
        null_reasons={},
    ))

    # 2. GovInfo BILLSTATUS 119 bulk JSON listing
    ep_id = "ep-govinfo-billstatus-119"
    url = "https://www.govinfo.gov/bulkdata/json/BILLSTATUS/119"
    res = bounded_get(url)
    parsed_obj = None
    count = None
    newest_mod = None
    if res["http_status"] == 200:
        try:
            parsed_obj = json.loads(res["body"].decode("utf-8", errors="replace"))
            files = parsed_obj.get("files", [])
            count = len(files)
            newest_mod = max_iso_day([f.get("formattedLastModifiedTime") for f in files])
            # Save sanitized fixture
            (fixtures_dir / "govinfo_billstatus_119_listing.sample.json").write_text(
                json.dumps({"title": parsed_obj.get("title"), "file_count": count, "sample_files": files[:5]}, indent=2),
                encoding="utf-8",
            )
        except json.JSONDecodeError:
            parsed_obj = None
    probes.append({
        "probe_id": f"prb-{ep_id}-20261223",
        "endpoint_id": ep_id,
        "attempted_at_utc": res["attempted_at_utc"],
        "sanitized_request": f"GET {url}",
        "final_url": res["final_url"],
        "http_status": res["http_status"],
        "transport_error": res["transport_error"],
        "content_type": res["content_type"],
        "parse_result": "valid_json_object" if parsed_obj is not None else "parse_error",
        "identity_evidence_url": "https://www.govinfo.gov/bulkdata/BILLSTATUS",
        "sample_external_id": "BILLSTATUS-119",
        "sample_detail_url": "https://www.govinfo.gov/bulkdata/BILLSTATUS/119",
        "record_count": count,
        "newest_action_at": None,
        "newest_modified_at": newest_mod,
        "completeness": "full_listing" if parsed_obj else "none",
        "outcome": "verified_live" if parsed_obj else "http_error",
        "error_reason": None if parsed_obj else f"HTTP {res['http_status']}",
        "evidence_digest": res["digest"],
        "retry_after": res["retry_after"],
    })
    endpoints.append(make_endpoint_row(
        endpoint_id=ep_id,
        source_id="govinfo-bulk",
        body_ids=["body-us-congress"],
        jurisdiction_ids=["ocd-division/country:us"],
        sessions=["119th Congress (2025-2026)"],
        capability="bulk_status",
        publisher="U.S. Government Publishing Office (GPO)",
        platform="govinfo-bulkdata",
        method="GET",
        url_template="https://www.govinfo.gov/bulkdata/json/BILLSTATUS/{congress}/{billType}",
        portal_url="https://www.govinfo.gov/bulkdata/BILLSTATUS",
        clerk_url="https://clerk.house.gov/",
        docs_url="https://github.com/usgpo/bill-status",
        auth_mode="public_unauthenticated",
        response_format="application/json",
        pagination="directory_hierarchy (congress/billType)",
        incremental_field="formattedLastModifiedTime",
        timezone="America/New_York",
        history_start="108th Congress (2003)",
        reuse_terms_url="https://www.govinfo.gov/about/policies#copyright",
        access_mode="download",
        permitted_uses=["cache_metadata", "cache_text", "index_search", "embed_rag", "quote_with_citation", "redistribute_us_gov_works"],
        unresolved_uses=[],
        latest_probe_id=f"prb-{ep_id}-20261223",
        null_reasons={},
    ))

    # 3. GovInfo BILLS 119 bulk text listing
    ep_id = "ep-govinfo-bills-119"
    url = "https://www.govinfo.gov/bulkdata/json/BILLS/119"
    res = bounded_get(url)
    parsed_b = None
    b_count = None
    if res["http_status"] == 200:
        try:
            parsed_b = json.loads(res["body"].decode("utf-8", errors="replace"))
            b_count = len(parsed_b.get("files", []))
        except json.JSONDecodeError:
            parsed_b = None
    probes.append({
        "probe_id": f"prb-{ep_id}-20261223",
        "endpoint_id": ep_id,
        "attempted_at_utc": res["attempted_at_utc"],
        "sanitized_request": f"GET {url}",
        "final_url": res["final_url"],
        "http_status": res["http_status"],
        "transport_error": res["transport_error"],
        "content_type": res["content_type"],
        "parse_result": "valid_json_object" if parsed_b is not None else "parse_error",
        "identity_evidence_url": "https://www.govinfo.gov/bulkdata/BILLS",
        "sample_external_id": "BILLS-119",
        "sample_detail_url": "https://www.govinfo.gov/bulkdata/BILLS/119",
        "record_count": b_count,
        "newest_action_at": None,
        "newest_modified_at": None,
        "completeness": "full_listing" if parsed_b else "none",
        "outcome": "verified_live" if parsed_b else "http_error",
        "error_reason": None if parsed_b else f"HTTP {res['http_status']}",
        "evidence_digest": res["digest"],
        "retry_after": res["retry_after"],
    })
    endpoints.append(make_endpoint_row(
        endpoint_id=ep_id,
        source_id="govinfo-bulk",
        body_ids=["body-us-congress"],
        jurisdiction_ids=["ocd-division/country:us"],
        sessions=["119th Congress (2025-2026)"],
        capability="bulk_text",
        publisher="U.S. Government Publishing Office (GPO)",
        platform="govinfo-bulkdata",
        method="GET",
        url_template="https://www.govinfo.gov/bulkdata/json/BILLS/{congress}/{session}/{billType}",
        portal_url="https://www.govinfo.gov/bulkdata/BILLS",
        clerk_url="https://clerk.house.gov/",
        docs_url="https://github.com/usgpo/bulk-data",
        auth_mode="public_unauthenticated",
        response_format="application/xml",
        pagination="directory_hierarchy (congress/session/billType)",
        incremental_field="formattedLastModifiedTime",
        timezone="America/New_York",
        history_start="103rd Congress (1993)",
        reuse_terms_url="https://www.govinfo.gov/about/policies#copyright",
        access_mode="download",
        permitted_uses=["cache_metadata", "cache_text", "index_search", "embed_rag", "quote_with_citation", "redistribute_us_gov_works"],
        unresolved_uses=[],
        latest_probe_id=f"prb-{ep_id}-20261223",
        null_reasons={},
    ))

    # 4. GovInfo BILLSTATUS-119hr1.xml primary document verification
    ep_id = "ep-govinfo-billstatus-xml"
    url = "https://www.govinfo.gov/bulkdata/BILLSTATUS/119/hr/BILLSTATUS-119hr1.xml"
    res = bounded_get(url, accept="application/xml", max_bytes=4_194_304)
    xml_ok = False
    act_date = None
    mod_date = None
    if res["http_status"] == 200:
        xml_text = res["body"].decode("utf-8", errors="replace")
        xml_ok = "<billStatus" in xml_text and "</billStatus>" in xml_text
        if xml_ok:
            m_act = re.search(r"<latestAction>.*?<actionDate>(\d{4}-\d{2}-\d{2})</actionDate>", xml_text, re.S)
            m_mod = re.search(r"<updateDate>(\d{4}-\d{2}-\d{2})", xml_text)
            act_date = m_act.group(1) if m_act else None
            mod_date = m_mod.group(1) if m_mod else None
    probes.append({
        "probe_id": f"prb-{ep_id}-20261223",
        "endpoint_id": ep_id,
        "attempted_at_utc": res["attempted_at_utc"],
        "sanitized_request": f"GET {url}",
        "final_url": res["final_url"],
        "http_status": res["http_status"],
        "transport_error": res["transport_error"],
        "content_type": res["content_type"],
        "parse_result": "valid_xml" if xml_ok else "parse_error",
        "identity_evidence_url": "https://www.congress.gov/bill/119th-congress/house-bill/1",
        "sample_external_id": "us-119-hr-1",
        "sample_detail_url": "https://www.congress.gov/bill/119th-congress/house-bill/1",
        "record_count": 1 if xml_ok else 0,
        "newest_action_at": act_date,
        "newest_modified_at": mod_date,
        "completeness": "bounded_sample" if xml_ok else "none",
        "outcome": "verified_live" if xml_ok else "http_error",
        "error_reason": None if xml_ok else f"HTTP {res['http_status']}",
        "evidence_digest": res["digest"],
        "retry_after": res["retry_after"],
    })
    endpoints.append(make_endpoint_row(
        endpoint_id=ep_id,
        source_id="govinfo-bulk",
        body_ids=["body-us-congress"],
        jurisdiction_ids=["ocd-division/country:us"],
        sessions=["119th Congress (2025-2026)"],
        capability="bill_detail",
        publisher="U.S. Government Publishing Office (GPO)",
        platform="govinfo-bulkdata",
        method="GET",
        url_template="https://www.govinfo.gov/bulkdata/BILLSTATUS/{congress}/{billType}/BILLSTATUS-{congress}{billType}{number}.xml",
        portal_url="https://www.govinfo.gov/bulkdata/BILLSTATUS",
        clerk_url="https://clerk.house.gov/",
        docs_url="https://github.com/usgpo/bill-status",
        auth_mode="public_unauthenticated",
        response_format="application/xml",
        pagination=None,
        incremental_field="updateDate",
        timezone="America/New_York",
        history_start="108th Congress (2003)",
        reuse_terms_url="https://www.govinfo.gov/about/policies#copyright",
        access_mode="download",
        permitted_uses=["cache_metadata", "cache_text", "index_search", "embed_rag", "quote_with_citation", "redistribute_us_gov_works"],
        unresolved_uses=[],
        latest_probe_id=f"prb-{ep_id}-20261223",
        null_reasons={"pagination": "Single-bill XML object addressed by deterministic key"},
    ))

    # 5. Federal Register v1 (adjacent rulemaking)
    ep_id = "ep-federalregister-docs"
    url = "https://www.federalregister.gov/api/v1/documents.json?per_page=3"
    res = bounded_get(url)
    fr_ok = False
    fr_cnt = None
    fr_id = None
    fr_url = None
    fr_date = None
    if res["http_status"] == 200:
        try:
            d = json.loads(res["body"].decode("utf-8", errors="replace"))
            results = d.get("results", [])
            fr_ok = isinstance(results, list) and len(results) > 0
            fr_cnt = len(results)
            if fr_ok:
                fr_id = results[0].get("document_number")
                fr_url = results[0].get("html_url")
                fr_date = max_iso_day([r.get("publication_date") for r in results])
                (fixtures_dir / "federalregister_documents.sample.json").write_text(
                    json.dumps({"count": d.get("count"), "sample": [
                        {k: r.get(k) for k in ("document_number", "title", "type", "publication_date", "html_url")}
                        for r in results[:3]
                    ]}, indent=2),
                    encoding="utf-8",
                )
        except json.JSONDecodeError:
            fr_ok = False
    probes.append({
        "probe_id": f"prb-{ep_id}-20261223",
        "endpoint_id": ep_id,
        "attempted_at_utc": res["attempted_at_utc"],
        "sanitized_request": f"GET {url}",
        "final_url": res["final_url"],
        "http_status": res["http_status"],
        "transport_error": res["transport_error"],
        "content_type": res["content_type"],
        "parse_result": "valid_json_object" if fr_ok else "parse_error",
        "identity_evidence_url": "https://www.federalregister.gov/developers/documentation/api/v1",
        "sample_external_id": fr_id,
        "sample_detail_url": fr_url,
        "record_count": fr_cnt,
        "newest_action_at": fr_date,
        "newest_modified_at": fr_date,
        "completeness": "bounded_sample" if fr_ok else "none",
        "outcome": "verified_live" if fr_ok else "http_error",
        "error_reason": None if fr_ok else f"HTTP {res['http_status']}",
        "evidence_digest": res["digest"],
        "retry_after": res["retry_after"],
    })
    endpoints.append(make_endpoint_row(
        endpoint_id=ep_id,
        source_id="federalregister-v1",
        body_ids=["body-us-federal-register"],
        jurisdiction_ids=["ocd-division/country:us"],
        sessions=["continuous_daily"],
        capability="adjacent_rulemaking",
        publisher="Office of the Federal Register (NARA/GPO)",
        platform="federalregister-api-v1",
        method="GET",
        url_template="https://www.federalregister.gov/api/v1/documents.json?per_page={per_page}&page={page}",
        portal_url="https://www.federalregister.gov/",
        clerk_url="https://www.archives.gov/federal-register",
        docs_url="https://www.federalregister.gov/developers/documentation/api/v1",
        auth_mode="public_unauthenticated",
        response_format="application/json",
        pagination="page+per_page (max 1000, 10k result window)",
        incremental_field="publication_date",
        timezone="America/New_York",
        history_start="1994-01-01",
        reuse_terms_url="https://www.federalregister.gov/reader-aids/office-of-the-federal-register-announcements",
        access_mode="download",
        permitted_uses=["cache_metadata", "cache_text", "index_search", "embed_rag", "quote_with_citation", "redistribute_us_gov_works"],
        unresolved_uses=[],
        latest_probe_id=f"prb-{ep_id}-20261223",
        null_reasons={},
    ))


def _probe_state_sources(
    endpoints: list[dict[str, Any]],
    probes: list[dict[str, Any]],
) -> None:
    # 6. Open States v3 CA bills (unauth) + OpenAPI schema (public)
    ep_id = "ep-openstates-ca-bills"
    url = "https://v3.openstates.org/bills?jurisdiction=California&per_page=3"
    res = bounded_get(url)
    outcome, err = classify_http_failure(res["http_status"], res["transport_error"])
    probes.append({
        "probe_id": f"prb-{ep_id}-20261223",
        "endpoint_id": ep_id,
        "attempted_at_utc": res["attempted_at_utc"],
        "sanitized_request": f"GET {url}",
        "final_url": res["final_url"],
        "http_status": res["http_status"],
        "transport_error": res["transport_error"],
        "content_type": res["content_type"],
        "parse_result": "valid_json_object" if res["body"].startswith(b"{") else "not_parsed",
        "identity_evidence_url": "https://docs.openstates.org/api-v3/",
        "sample_external_id": None,
        "sample_detail_url": None,
        "record_count": None,
        "newest_action_at": None,
        "newest_modified_at": None,
        "completeness": "none",
        "outcome": outcome,
        "error_reason": err + " (OPENSTATES_API_KEY not configured in read-only census environment)",
        "evidence_digest": res["digest"],
        "retry_after": res["retry_after"],
    })
    endpoints.append(make_endpoint_row(
        endpoint_id=ep_id,
        source_id="openstates-ca",
        body_ids=["body-us-ca-legislature"],
        jurisdiction_ids=["ocd-division/country:us/state:ca"],
        sessions=["2025-2026", "2027-2028"],
        capability="bills_list",
        publisher="Plural Policy / Open States",
        platform="openstates-api-v3",
        method="GET",
        url_template="https://v3.openstates.org/bills?jurisdiction={jurisdiction}&updated_since={iso}&page={page}&per_page={per_page}",
        portal_url="https://openstates.org/ca/bills/",
        clerk_url="https://clerk.assembly.ca.gov/",
        docs_url="https://docs.openstates.org/api-v3/",
        auth_mode="api_key_header",
        response_format="application/json",
        pagination="page+per_page (max 20)",
        incremental_field="updated_since",
        timezone="America/Los_Angeles",
        history_start="2009-2010",
        reuse_terms_url="https://docs.openstates.org/data-use/",
        access_mode="metadata-plus-link",
        permitted_uses=["cache_metadata", "link_to_official_sources", "index_metadata_with_attribution"],
        unresolved_uses=["api_rate_tier_commercial_redistribution", "downstream_state_copyright_on_linked_text"],
        latest_probe_id=f"prb-{ep_id}-20261223",
        null_reasons={},
    ))

    ep_id = "ep-openstates-openapi"
    url = "https://v3.openstates.org/openapi.json"
    res = bounded_get(url)
    oa_ok = False
    oa_paths = None
    if res["http_status"] == 200:
        try:
            d = json.loads(res["body"].decode("utf-8", errors="replace"))
            oa_ok = isinstance(d.get("paths"), dict)
            oa_paths = len(d.get("paths", {}))
        except json.JSONDecodeError:
            oa_ok = False
    probes.append({
        "probe_id": f"prb-{ep_id}-20261223",
        "endpoint_id": ep_id,
        "attempted_at_utc": res["attempted_at_utc"],
        "sanitized_request": f"GET {url}",
        "final_url": res["final_url"],
        "http_status": res["http_status"],
        "transport_error": res["transport_error"],
        "content_type": res["content_type"],
        "parse_result": "valid_json_object" if oa_ok else "parse_error",
        "identity_evidence_url": "https://v3.openstates.org/docs",
        "sample_external_id": "openstates-openapi-v3",
        "sample_detail_url": "https://v3.openstates.org/docs",
        "record_count": oa_paths,
        "newest_action_at": None,
        "newest_modified_at": None,
        "completeness": "full_listing" if oa_ok else "none",
        "outcome": "verified_live" if oa_ok else "http_error",
        "error_reason": None if oa_ok else f"HTTP {res['http_status']}",
        "evidence_digest": res["digest"],
        "retry_after": res["retry_after"],
    })
    endpoints.append(make_endpoint_row(
        endpoint_id=ep_id,
        source_id="openstates-ca",
        body_ids=["body-us-ca-legislature"],
        jurisdiction_ids=["ocd-division/country:us/state:ca"],
        sessions=["all_50_states_dc_pr"],
        capability="openapi_schema",
        publisher="Plural Policy / Open States",
        platform="openstates-api-v3",
        method="GET",
        url_template="https://v3.openstates.org/openapi.json",
        portal_url="https://v3.openstates.org/docs",
        clerk_url=None,
        docs_url="https://docs.openstates.org/api-v3/",
        auth_mode="public_unauthenticated",
        response_format="application/json",
        pagination=None,
        incremental_field=None,
        timezone="UTC",
        history_start=None,
        reuse_terms_url="https://docs.openstates.org/data-use/",
        access_mode="download",
        permitted_uses=["schema_validation", "client_generation"],
        unresolved_uses=[],
        latest_probe_id=f"prb-{ep_id}-20261223",
        null_reasons={
            "clerk_url": "Multi-state aggregator schema endpoint; no single clerk",
            "pagination": "Single OpenAPI document",
            "incremental_field": "Static contract specification",
            "history_start": "Not applicable to API schema",
        },
    ))

    # 7. California LegInfo official downloadable database index + web portal
    ep_id = "ep-ca-leginfo-downloads"
    url = "https://downloads.leginfo.legislature.ca.gov/"
    res = bounded_get(url, accept="text/html")
    body_txt = res["body"].decode("utf-8", errors="replace")
    zips = re.findall(r'href="([^"]+\.zip)"', body_txt, re.I)
    ca_ok = res["http_status"] == 200 and len(zips) > 0
    probes.append({
        "probe_id": f"prb-{ep_id}-20261223",
        "endpoint_id": ep_id,
        "attempted_at_utc": res["attempted_at_utc"],
        "sanitized_request": f"GET {url}",
        "final_url": res["final_url"],
        "http_status": res["http_status"],
        "transport_error": res["transport_error"],
        "content_type": res["content_type"],
        "parse_result": "valid_html" if ca_ok else ("login_page_detected" if LOGIN_HTML_RE.search(body_txt) else "not_parsed"),
        "identity_evidence_url": "https://leginfo.legislature.ca.gov/",
        "sample_external_id": zips[-1] if zips else None,
        "sample_detail_url": f"https://downloads.leginfo.legislature.ca.gov/{zips[-1]}" if zips else None,
        "record_count": len(zips) if ca_ok else 0,
        "newest_action_at": None,
        "newest_modified_at": None,
        "completeness": "full_listing" if ca_ok else "none",
        "outcome": "verified_live" if ca_ok else classify_http_failure(res["http_status"], res["transport_error"])[0],
        "error_reason": None if ca_ok else f"HTTP {res['http_status']} / zips={len(zips)}",
        "evidence_digest": res["digest"],
        "retry_after": res["retry_after"],
    })
    endpoints.append(make_endpoint_row(
        endpoint_id=ep_id,
        source_id="ca-leginfo-pubinfo",
        body_ids=["body-us-ca-legislature"],
        jurisdiction_ids=["ocd-division/country:us/state:ca"],
        sessions=["1989-2026 archives", "2025-2026", "2027-2028"],
        capability="bulk_database",
        publisher="California Office of Legislative Counsel",
        platform="ca-leginfo-pubinfo",
        method="GET",
        url_template="https://downloads.leginfo.legislature.ca.gov/pubinfo_{archive_or_day}.zip",
        portal_url="https://leginfo.legislature.ca.gov/",
        clerk_url="https://clerk.assembly.ca.gov/",
        docs_url="https://downloads.leginfo.legislature.ca.gov/pubinfo_Readme.pdf",
        auth_mode="public_unauthenticated",
        response_format="application/zip",
        pagination="annual_full_plus_daily_weekday_zip",
        incremental_field="pubinfo_{Mon..Sat}.zip",
        timezone="America/Los_Angeles",
        history_start="1989",
        reuse_terms_url="https://leginfo.legislature.ca.gov/faces/disclaimer.xhtml",
        access_mode="download",
        permitted_uses=["cache_metadata", "cache_text", "index_search", "embed_rag", "quote_with_citation", "public_record_redistribution"],
        unresolved_uses=["verify_statute_disclaimer_commercial_attribution_wording"],
        latest_probe_id=f"prb-{ep_id}-20261223",
        null_reasons={},
    ))

    # 8. NY Senate Open Legislation v3 (unauth check)
    ep_id = "ep-ny-openleg-bills"
    url = "https://legislation.nysenate.gov/api/3/bills/2025?limit=3"
    res = bounded_get(url)
    outcome, err = classify_http_failure(res["http_status"], res["transport_error"])
    probes.append({
        "probe_id": f"prb-{ep_id}-20261223",
        "endpoint_id": ep_id,
        "attempted_at_utc": res["attempted_at_utc"],
        "sanitized_request": f"GET {url}",
        "final_url": res["final_url"],
        "http_status": res["http_status"],
        "transport_error": res["transport_error"],
        "content_type": res["content_type"],
        "parse_result": "valid_json_object" if res["body"].startswith(b"{") else "not_parsed",
        "identity_evidence_url": "https://legislation.nysenate.gov/static/docs/html/index.html",
        "sample_external_id": None,
        "sample_detail_url": None,
        "record_count": None,
        "newest_action_at": None,
        "newest_modified_at": None,
        "completeness": "none",
        "outcome": outcome,
        "error_reason": err + " (NY Open Legislation requires free API key)",
        "evidence_digest": res["digest"],
        "retry_after": res["retry_after"],
    })
    endpoints.append(make_endpoint_row(
        endpoint_id=ep_id,
        source_id="ny-openleg",
        body_ids=["body-us-ny-legislature"],
        jurisdiction_ids=["ocd-division/country:us/state:ny"],
        sessions=["2025-2026"],
        capability="bills_list",
        publisher="New York State Senate",
        platform="ny-open-legislation-v3",
        method="GET",
        url_template="https://legislation.nysenate.gov/api/3/bills/{sessionYear}?limit={limit}&offset={offset}",
        portal_url="https://legislation.nysenate.gov/",
        clerk_url="https://www.nysenate.gov/",
        docs_url="https://legislation.nysenate.gov/static/docs/html/index.html",
        auth_mode="api_key_query",
        response_format="application/json",
        pagination="offset+limit (max 1000)",
        incremental_field="updates/{fromDateTime}/{toDateTime}",
        timezone="America/New_York",
        history_start="2009",
        reuse_terms_url="https://www.nysenate.gov/policies-and-waivers",
        access_mode="pending-review",
        permitted_uses=["link_to_official_sources"],
        unresolved_uses=["cache_text", "embed_rag", "redistribution_pending_key_and_terms_review"],
        latest_probe_id=f"prb-{ep_id}-20261223",
        null_reasons={},
    ))


def set_status_from_probes(
    bodies: list[dict[str, Any]],
    endpoints: list[dict[str, Any]],
    probes: list[dict[str, Any]],
) -> None:
    """Give each body the best status its own probes support, replacing the initial value."""
    outcome_by_ep = {p["endpoint_id"]: p["outcome"] for p in probes}
    status_by_outcome = (
        ("verified_live", "verified_live"),
        ("verified_stale_archived", "verified_stale_archived"),
        ("auth_needed", "verified_auth_gated"),
    )
    for body in bodies:
        outcomes = {
            outcome_by_ep.get(ep["endpoint_id"])
            for ep in endpoints
            # A reachable API description does not show that the records are reachable.
            if body["body_id"] in ep["body_ids"] and ep["endpoint_id"] != "ep-openstates-openapi"
        }
        body["verification_status"] = next(
            (status for outcome, status in status_by_outcome if outcome in outcomes), "verified_link_only"
        )


def probe_federal_and_state(
    bodies: list[dict[str, Any]],
    endpoints: list[dict[str, Any]],
    probes: list[dict[str, Any]],
    fixtures_dir: Path,
) -> None:
    _probe_federal_sources(bodies, endpoints, probes, fixtures_dir)
    _probe_state_sources(endpoints, probes)
    set_status_from_probes(bodies, endpoints, probes)


def probe_legistar_client(
    *,
    client: str,
    name: str,
    ocd_id: str,
    roster_id: str,
    level: str,
    state_abbr: str,
    configured: bool,
    bodies: list[dict[str, Any]],
    endpoints: list[dict[str, Any]],
    probes: list[dict[str, Any]],
    fixtures_dir: Path,
    probe_all_three: bool = True,
) -> dict[str, Any]:
    body_id = f"body-legistar-{client}"
    tz = STATE_TZ.get(state_abbr, "America/Los_Angeles")
    source_id = f"legistar-{client}"

    # 1. Matters
    ep_m = f"ep-legistar-{client}-matters"
    url_m = f"https://webapi.legistar.com/v1/{client}/matters?$top=3&$orderby=MatterLastModifiedUtc%20desc"
    res_m = bounded_get(url_m)
    prb_m, parsed_m = analyze_legistar_response(client, "bills_list", res_m, ep_m, url_m)
    probes.append(prb_m)
    time.sleep(POLITE_DELAY_S)

    if client == "lacounty" and parsed_m:
        sanitized = [
            {k: row.get(k) for k in ("MatterId", "MatterFile", "MatterTypeName", "MatterStatusName", "MatterIntroDate", "MatterLastModifiedUtc", "MatterBodyName")}
            for row in parsed_m[:3]
        ]
        (fixtures_dir / "legistar_lacounty_matters_metadata.sample.json").write_text(
            json.dumps({"client": "lacounty", "note": "Sanitized public metadata excerpt only; no full text or attachments.", "items": sanitized}, indent=2),
            encoding="utf-8",
        )

    endpoints.append(make_endpoint_row(
        endpoint_id=ep_m,
        source_id=source_id,
        body_ids=[body_id],
        jurisdiction_ids=[ocd_id],
        sessions=["continuous_matter_docket"],
        capability="bills_list",
        publisher=f"{name} via Granicus Legistar",
        platform="legistar-webapi-v1",
        method="GET",
        url_template=f"https://webapi.legistar.com/v1/{client}/matters?$top={{top}}&$skip={{skip}}&$orderby=MatterLastModifiedUtc%20desc",
        portal_url=f"https://{client}.legistar.com/Legislation.aspx",
        clerk_url=f"https://{client}.legistar.com/",
        docs_url="https://webapi.legistar.com/Home/Examples",
        auth_mode="token_required" if prb_m["outcome"] == "auth_needed" else "public_unauthenticated",
        response_format="application/json",
        pagination="odata $top+$skip (max 1000)",
        incremental_field="MatterLastModifiedUtc",
        timezone=tz,
        history_start=None,
        reuse_terms_url=None,
        access_mode="metadata-plus-link" if prb_m["outcome"] in ("verified_live", "verified_stale_archived") else "pending-review",
        permitted_uses=["link_to_official_portal"] if prb_m["outcome"] in ("verified_live", "verified_stale_archived") else [],
        unresolved_uses=["bulk_text_redistribution", "attachment_caching", "rag_embedding_terms_per_municipality"],
        latest_probe_id=prb_m["probe_id"],
        null_reasons={
            "history_start": "Not enumerated in bounded $top=3 sample",
            "reuse_terms_url": "Granicus Legistar WebAPI omits per-tenant license metadata; requires municipal clerk policy review",
        },
    ))

    # 2. Bodies + 3. Events (when probe_all_three)
    prb_b = None
    prb_e = None
    if probe_all_three:
        ep_b = f"ep-legistar-{client}-bodies"
        url_b = f"https://webapi.legistar.com/v1/{client}/bodies?$top=5"
        res_b = bounded_get(url_b)
        prb_b, _ = analyze_legistar_response(client, "bodies", res_b, ep_b, url_b)
        probes.append(prb_b)
        time.sleep(POLITE_DELAY_S)
        endpoints.append(make_endpoint_row(
            endpoint_id=ep_b,
            source_id=source_id,
            body_ids=[body_id],
            jurisdiction_ids=[ocd_id],
            sessions=["continuous_matter_docket"],
            capability="bodies",
            publisher=f"{name} via Granicus Legistar",
            platform="legistar-webapi-v1",
            method="GET",
            url_template=f"https://webapi.legistar.com/v1/{client}/bodies?$top={{top}}&$skip={{skip}}",
            portal_url=f"https://{client}.legistar.com/DepartmentDetail.aspx",
            clerk_url=f"https://{client}.legistar.com/",
            docs_url="https://webapi.legistar.com/Home/Examples",
            auth_mode="token_required" if prb_b["outcome"] == "auth_needed" else "public_unauthenticated",
            response_format="application/json",
            pagination="odata $top+$skip",
            incremental_field="BodyLastModifiedUtc",
            timezone=tz,
            history_start=None,
            reuse_terms_url=None,
            access_mode="metadata-plus-link" if prb_b["outcome"] == "verified_live" else "pending-review",
            permitted_uses=["link_to_official_portal"] if prb_b["outcome"] == "verified_live" else [],
            unresolved_uses=["municipal_terms_review"],
            latest_probe_id=prb_b["probe_id"],
            null_reasons={
                "history_start": "Not applicable to bodies reference table",
                "reuse_terms_url": "Per-municipality terms not published in API response",
            },
        ))

        ep_e = f"ep-legistar-{client}-events"
        url_e = f"https://webapi.legistar.com/v1/{client}/events?$top=3&$orderby=EventDate%20desc"
        res_e = bounded_get(url_e)
        prb_e, _ = analyze_legistar_response(client, "events_calendar", res_e, ep_e, url_e)
        probes.append(prb_e)
        time.sleep(POLITE_DELAY_S)
        endpoints.append(make_endpoint_row(
            endpoint_id=ep_e,
            source_id=source_id,
            body_ids=[body_id],
            jurisdiction_ids=[ocd_id],
            sessions=["continuous_matter_docket"],
            capability="events_calendar",
            publisher=f"{name} via Granicus Legistar",
            platform="legistar-webapi-v1",
            method="GET",
            url_template=f"https://webapi.legistar.com/v1/{client}/events?$top={{top}}&$skip={{skip}}&$orderby=EventDate%20desc",
            portal_url=f"https://{client}.legistar.com/Calendar.aspx",
            clerk_url=f"https://{client}.legistar.com/",
            docs_url="https://webapi.legistar.com/Home/Examples",
            auth_mode="token_required" if prb_e["outcome"] == "auth_needed" else "public_unauthenticated",
            response_format="application/json",
            pagination="odata $top+$skip",
            incremental_field="EventLastModifiedUtc",
            timezone=tz,
            history_start=None,
            reuse_terms_url=None,
            access_mode="metadata-plus-link" if prb_e["outcome"] == "verified_live" else "pending-review",
            permitted_uses=["link_to_official_portal"] if prb_e["outcome"] == "verified_live" else [],
            unresolved_uses=["agenda_attachment_redistribution", "municipal_terms_review"],
            latest_probe_id=prb_e["probe_id"],
            null_reasons={
                "history_start": "Not enumerated in bounded $top=3 sample",
                "reuse_terms_url": "Per-municipality terms not published in API response",
            },
        ))

    if prb_m["outcome"] == "verified_live":
        b_status = "verified_live"
    elif prb_m["outcome"] == "verified_stale_archived":
        b_status = "verified_stale_archived"
    elif prb_m["outcome"] == "auth_needed":
        b_status = "verified_auth_gated"
    else:
        b_status = "verified_link_only"

    bodies.append({
        "body_id": body_id,
        "roster_id": roster_id,
        "ocd_id": ocd_id,
        "name": f"{name} Legislative Body",
        "level": level,
        "chamber_structure": "board_of_supervisors" if level == "county" else "council",
        "authority_url": f"https://{client}.legistar.com/Legislation.aspx",
        "clerk_url": f"https://{client}.legistar.com/",
        "timezone": tz,
        "platform": "legistar-webapi-v1",
        "configured_in_utp": configured,
        "utp_source_slug": source_id if configured else None,
        "verification_status": b_status,
        "notes": f"Matters outcome={prb_m['outcome']} (http={prb_m['http_status']}, newest_mod={prb_m['newest_modified_at']}); "
                 f"events={prb_e['outcome'] if prb_e else 'untested'}.",
    })
    return {
        "client": client,
        "matters_outcome": prb_m["outcome"],
        "matters_http": prb_m["http_status"],
        "newest_mod": prb_m["newest_modified_at"],
        "newest_act": prb_m["newest_action_at"],
        "events_outcome": prb_e["outcome"] if prb_e else None,
        "bodies_outcome": prb_b["outcome"] if prb_b else None,
    }


def probe_priority_non_legistar_portals(
    bodies: list[dict[str, Any]],
    endpoints: list[dict[str, Any]],
    probes: list[dict[str, Any]],
) -> None:
    targets = [
        (
            "body-lacity-council", "us-place-0644000", "ocd-division/country:us/state:ca/place:los_angeles",
            "Los Angeles City Council", "municipal", "America/Los_Angeles", "lacity-lms",
            "ep-lacity-lms-portal", "lacity-lms", "City of Los Angeles Office of the City Clerk",
            "https://lms.lacity.gov/home", "https://clerk.lacity.gov/",
            "Legacy CFMS (cityclerk.lacity.org) retired; replaced by Los Angeles Legislative Management System (lms.lacity.gov).",
        ),
        (
            "body-sandiego-council", "us-place-0666000", "ocd-division/country:us/state:ca/place:san_diego",
            "San Diego City Council", "municipal", "America/Los_Angeles", "hyland-onbase",
            "ep-sandiego-onbase-portal", "sandiego-onbase", "City of San Diego Office of the City Clerk",
            "https://sandiego.hylandcloud.com/211agendaonlinecouncil/", "https://www.sandiego.gov/city-clerk",
            "San Diego uses Hyland OnBase Cloud for Council dockets and committee agendas; no public REST API documented.",
        ),
    ]
    for (
        body_id, roster_id, ocd_id, name, level, tz, platform,
        ep_id, source_id, publisher, url, clerk_url, note
    ) in targets:
        res = bounded_get(url, accept="text/html")
        body_txt = res["body"].decode("utf-8", errors="replace")
        ok = res["http_status"] == 200 and not LOGIN_HTML_RE.search(body_txt)
        parse_res = "login_page_detected" if (res["http_status"] == 200 and LOGIN_HTML_RE.search(body_txt)) else ("valid_html" if ok else "not_parsed")
        if ok:
            outcome = "verified_live"
            err_reason = None
        elif parse_res == "login_page_detected":
            outcome = "auth_needed"
            err_reason = "HTTP 200 returned login/challenge page"
        elif res["http_status"] == 202:
            outcome = "blocked"
            err_reason = "HTTP 202 WAF/JS challenge on clerk SPA; do not bypass, use link-only"
        else:
            outcome, err_reason = classify_http_failure(res["http_status"], res["transport_error"])
        probes.append({
            "probe_id": f"prb-{ep_id}-20261223",
            "endpoint_id": ep_id,
            "attempted_at_utc": res["attempted_at_utc"],
            "sanitized_request": f"GET {url}",
            "final_url": res["final_url"],
            "http_status": res["http_status"],
            "transport_error": res["transport_error"],
            "content_type": res["content_type"],
            "parse_result": parse_res,
            "identity_evidence_url": clerk_url,
            "sample_external_id": None,
            "sample_detail_url": res["final_url"],
            "record_count": None,
            "newest_action_at": None,
            "newest_modified_at": None,
            "completeness": "unknown" if ok else "none",
            "outcome": outcome,
            "error_reason": err_reason,
            "evidence_digest": res["digest"],
            "retry_after": res["retry_after"],
        })
        endpoints.append(make_endpoint_row(
            endpoint_id=ep_id,
            source_id=source_id,
            body_ids=[body_id],
            jurisdiction_ids=[ocd_id],
            sessions=["current_council_docket"],
            capability="human_portal",
            publisher=publisher,
            platform=platform,
            method="GET",
            url_template=url,
            portal_url=url,
            clerk_url=clerk_url,
            docs_url=None,
            auth_mode="public_unauthenticated",
            response_format="text/html",
            pagination=None,
            incremental_field=None,
            timezone=tz,
            history_start=None,
            reuse_terms_url=None,
            access_mode="link-only",
            permitted_uses=["link_to_official_portal"],
            unresolved_uses=["automated_scraping", "cache_text", "embed_rag"],
            latest_probe_id=f"prb-{ep_id}-20261223",
            null_reasons={
                "docs_url": "No public API documentation identified for this clerk portal",
                "pagination": "Interactive HTML web application, not a REST feed",
                "incremental_field": "No documented machine cursor",
                "history_start": "Not enumerated in homepage probe",
                "reuse_terms_url": "Requires municipal clerk terms review",
            },
        ))
        bodies.append({
            "body_id": body_id,
            "roster_id": roster_id,
            "ocd_id": ocd_id,
            "name": name,
            "level": level,
            "chamber_structure": "council",
            "authority_url": url,
            "clerk_url": clerk_url,
            "timezone": tz,
            "platform": platform,
            "configured_in_utp": False,
            "utp_source_slug": None,
            "verification_status": "verified_link_only",
            "notes": note,
        })


def build_status_rules() -> list[dict[str, Any]]:
    return [
        {
            "rule_id": "sr-fed-active-v1",
            "version": "v1.0",
            "scope_level": "federal",
            "platform_or_jurisdiction": "congress-gov+govinfo",
            "instrument_types": ["hr", "s", "hjres", "sjres", "hconres", "sconres", "hres", "sres"],
            "raw_status_pattern": "^(Introduced|Referred to|Ordered to be Reported|Placed on .* Calendar|Passed (House|Senate)|Resolving Differences)",
            "public_bucket": "active",
            "requires_valid_session": True,
            "exclude_from_default_legislation": False,
            "evidence_citation": "https://www.congress.gov/help/legislative-glossary & GovInfo BILLSTATUS action codes",
            "notes": "Active only during current Congress; all un-enacted federal bills expire at sine die adjournment of a Congress (no carryover).",
        },
        {
            "rule_id": "sr-fed-awaiting-exec-v1",
            "version": "v1.0",
            "scope_level": "federal",
            "platform_or_jurisdiction": "congress-gov+govinfo",
            "instrument_types": ["hr", "s", "hjres", "sjres"],
            "raw_status_pattern": "^(Presented to President|Cleared for White House)",
            "public_bucket": "awaiting_executive_decision",
            "requires_valid_session": True,
            "exclude_from_default_legislation": False,
            "evidence_citation": "U.S. Const. Art. I, Sec. 7; GovInfo BILLSTATUS actionCode 28000",
            "notes": "Displayed separately from open legislative debate.",
        },
        {
            "rule_id": "sr-fed-veto-override-v1",
            "version": "v1.0",
            "scope_level": "federal",
            "platform_or_jurisdiction": "congress-gov+govinfo",
            "instrument_types": ["hr", "s", "hjres", "sjres"],
            "raw_status_pattern": "^Vetoed by President(?!.*(Failed of passage|Sustained))",
            "public_bucket": "pending_override_or_reconsideration",
            "requires_valid_session": True,
            "exclude_from_default_legislation": False,
            "evidence_citation": "U.S. Const. Art. I, Sec. 7; Congress.gov legislative status",
            "notes": "Requires verified non-pocket veto within the same Congress without a sustained-veto vote.",
        },
        {
            "rule_id": "sr-fed-terminal-v1",
            "version": "v1.0",
            "scope_level": "federal",
            "platform_or_jurisdiction": "congress-gov+govinfo",
            "instrument_types": ["hr", "s", "hjres", "sjres", "hconres", "sconres", "hres", "sres"],
            "raw_status_pattern": "^(Became Public Law|Became Private Law|Pocket Vetoed|Failed of passage|Indefinitely postponed)",
            "public_bucket": "archived_terminal",
            "requires_valid_session": False,
            "exclude_from_default_legislation": False,
            "evidence_citation": "GovInfo BILLSTATUS terminal action codes 36000-45000",
            "notes": "Archive with disposition and effective/enactment date; also archive all bills from prior Congresses.",
        },
        {
            "rule_id": "sr-ca-two-year-carryover-v1",
            "version": "v1.0",
            "scope_level": "state",
            "platform_or_jurisdiction": "ocd-division/country:us/state:ca",
            "instrument_types": ["AB", "SB", "ACA", "SCA", "ACR", "SCR", "AJR", "SJR"],
            "raw_status_pattern": "^(In Committee|Read first time|Read second time|Read third time|Re-referred|Amended|Pending|Two-year bill)",
            "public_bucket": "carryover_pending",
            "requires_valid_session": True,
            "exclude_from_default_legislation": False,
            "evidence_citation": "Cal. Const. Art. IV, Sec. 10(c) & https://leginfo.legislature.ca.gov/",
            "notes": "California runs biennial sessions (e.g., 2025-2026); Year-1 bills may carry over to Year-2 if not defeated by Jan 31 house-of-origin deadline. Never carry over across biennial boundaries.",
        },
        {
            "rule_id": "sr-ca-terminal-v1",
            "version": "v1.0",
            "scope_level": "state",
            "platform_or_jurisdiction": "ocd-division/country:us/state:ca",
            "instrument_types": ["AB", "SB", "ACA", "SCA", "ACR", "SCR", "AJR", "SJR"],
            "raw_status_pattern": "^(Chaptered|Approved by Governor|Vetoed by Governor|Died pursuant to Art|Died on file|Failed passage|Withdrawn)",
            "public_bucket": "archived_terminal",
            "requires_valid_session": False,
            "exclude_from_default_legislation": False,
            "evidence_citation": "California Legislature pubinfo BILL_TBL / BILL_HISTORY_TBL status values",
            "notes": "Chaptered bills preserve chapter number and effective date; vetoed bills move to pending_override only if override motion is explicitly scheduled.",
        },
        {
            "rule_id": "sr-legistar-active-v1",
            "version": "v1.0",
            "scope_level": "all_local",
            "platform_or_jurisdiction": "legistar-webapi-v1",
            "instrument_types": ["Ordinance", "Resolution", "Bill", "Motion", "Charter Amendment", "Local Law"],
            "raw_status_pattern": "^(In Committee|Pending|Introduced|First Reading|Second Reading|Agenda Ready|Draft|Referred|Continued|Held|Active)",
            "public_bucket": "active",
            "requires_valid_session": False,
            "exclude_from_default_legislation": False,
            "evidence_citation": "Legistar MatterStatusName observed across 33 configured clients & src/lib/civic/legistar.ts",
            "notes": "Must verify MatterLastModifiedUtc is NOT treated as an action date (enforced in legistar.ts); stale >180d items without scheduled events downgrade to needs_verification.",
        },
        {
            "rule_id": "sr-legistar-terminal-v1",
            "version": "v1.0",
            "scope_level": "all_local",
            "platform_or_jurisdiction": "legistar-webapi-v1",
            "instrument_types": ["Ordinance", "Resolution", "Bill", "Motion", "Charter Amendment", "Local Law"],
            "raw_status_pattern": "^(Adopted|Approved|Enacted|Passed|Signed|Filed|Withdrawn|Failed|Denied|Defeated|Vetoed|Expired|Archived|Closed|Completed)",
            "public_bucket": "archived_terminal",
            "requires_valid_session": False,
            "exclude_from_default_legislation": False,
            "evidence_citation": "Legistar MatterStatusName + MatterPassedDate + MatterEnactmentDate",
            "notes": "A recent MatterLastModifiedUtc clerical edit on an Adopted/Filed record MUST NOT resurface it as active.",
        },
        {
            "rule_id": "sr-legistar-agenda-only-exclude-v1",
            "version": "v1.0",
            "scope_level": "all_local",
            "platform_or_jurisdiction": "legistar-webapi-v1",
            "instrument_types": ["Communication", "Minutes", "Proclamation", "Ceremonial", "Presentation", "Public Comment", "Informational", "Report", "Appointment", "Petition", "Notice", "Claim", "Commendation", "Adjournment", "Recognition"],
            "raw_status_pattern": ".*",
            "public_bucket": "agenda_only_excluded",
            "requires_valid_session": False,
            "exclude_from_default_legislation": True,
            "evidence_citation": "PLAN.md Section 6 & BOILERPLATE_MATTER_TYPE_RE in src/lib/civic/legistar.ts",
            "notes": "Minutes approvals, recognitions, proclamations, and routine communications are excluded from default legislative counts and feeds.",
        },
        {
            "rule_id": "sr-ambiguous-fallback-v1",
            "version": "v1.0",
            "scope_level": "all_local",
            "platform_or_jurisdiction": "all_platforms",
            "instrument_types": ["*"],
            "raw_status_pattern": "^(Unknown|Other|Unmapped|)$",
            "public_bucket": "needs_verification",
            "requires_valid_session": False,
            "exclude_from_default_legislation": False,
            "evidence_citation": "PLAN.md Section 6: ambiguous status excluded from confirmed active totals",
            "notes": "Excluded from confirmed-active counts until verified against primary clerk record; never infer defeat from disappearance.",
        },
    ]


def build_gaps(
    roster: list[dict[str, Any]],
    crosswalk: list[dict[str, Any]],
    endpoints: list[dict[str, Any]],
    probes_by_ep: dict[str, dict[str, Any]],
) -> list[dict[str, Any]]:
    gaps: list[dict[str, Any]] = [
        {
            "gap_id": "gap-prod-db-state-unknown",
            "roster_id": None,
            "endpoint_id": None,
            "category": "prod_db_state_unknown",
            "severity": "high",
            "summary": "Production Supabase table counts, deployed Vercel SHA, and cron receipts are unverified in this read-only run.",
            "evidence": "NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, and Vercel deployment/cron logs were not present in the isolated worktree environment.",
            "remediation": "Run read-only SQL count queries against production Supabase (jurisdictions, data_sources, bills, bill_versions, bill_actions, ingest_failures) and compare deployed SHA against e4935eb before Stage 3 migrations.",
            "blocks_pilot": True,
        },
        {
            "gap_id": "gap-miamidade-ocd-typo",
            "roster_id": "us-county-12086",
            "endpoint_id": "ep-legistar-miamidade-matters",
            "category": "upstream_data_defect",
            "severity": "medium",
            "summary": "src/lib/civic/legistar.ts uses invalid OCD ID county:miami_dade (underscore) instead of canonical county:miami-dade (hyphen).",
            "evidence": "Pinned opencivicdata/ocd-division-ids @ 795b0ae04ad199e32a40e20037cc083109b58c8b contains ocd-division/country:us/state:fl/county:miami-dade (place-12086) and no miami_dade row.",
            "remediation": "Correct ocdId via crosswalk migration without mutating existing bill UUIDs.",
            "blocks_pilot": False,
        },
        {
            "gap_id": "gap-openstates-ca-sb-missing-1470",
            "roster_id": "us-state-06",
            "endpoint_id": "ep-openstates-ca-bills",
            "category": "upstream_data_defect",
            "severity": "high",
            "summary": "Open States issue #1470 (2026-12-11, open) reports CA 2027-2028 Senate bills SB 1 to SB 40 missing from API.",
            "evidence": "https://github.com/openstates/issues/issues/1470 verified open on 2026-12-23.",
            "remediation": "Ingest California directly from official downloads.leginfo.legislature.ca.gov pubinfo ZIPs for pilot completeness and treat Open States as secondary discovery.",
            "blocks_pilot": False,
        },
        {
            "gap_id": "gap-congress-api-latency-505",
            "roster_id": "us-federal-00",
            "endpoint_id": "ep-congress-bills",
            "category": "upstream_data_defect",
            "severity": "medium",
            "summary": "Congress.gov API issue #505 (2026-12-05, active 2026-12-22) documents intermittent 90+ second latency.",
            "evidence": "https://github.com/LibraryOfCongress/api.congress.gov/issues/505 verified open on 2026-12-23.",
            "remediation": "Use GovInfo bulk BILLSTATUS/BILLS XML for full backfill and edition text; pair Congress.gov API with per-host retries and >15s timeout rather than synchronous Vercel page reads.",
            "blocks_pilot": False,
        },
        {
            "gap_id": "gap-eval-corpus-not-built",
            "roster_id": None,
            "endpoint_id": None,
            "category": "eval_corpus_not_built",
            "severity": "medium",
            "summary": "AutoResearch offline retrieval experiments not run: evaluator script, 200 human-reviewed questions, and permission-cleared full-text fixtures do not exist yet.",
            "evidence": "No scripts/civic/evaluate.mjs or research/retrieval.json exists at commit e4935eb.",
            "remediation": "Build permission-cleared corpus (GovInfo + CA LegInfo + verified pilot city), author 200 gold questions (120 dev / 80 holdout), and freeze evaluator before running trials.",
            "blocks_pilot": False,
        },
    ]

    # Per-endpoint gaps from live probe outcomes
    for ep in endpoints:
        eid = ep["endpoint_id"]
        prb = probes_by_ep[eid]
        out = prb["outcome"]
        if out == "auth_needed":
            gaps.append({
                "gap_id": f"gap-auth-{eid}",
                "roster_id": None,
                "endpoint_id": eid,
                "category": "auth_key_missing",
                "severity": "high" if eid in ("ep-congress-bills", "ep-openstates-ca-bills", "ep-legistar-nyc-matters") else "medium",
                "summary": f"{eid} returned HTTP {prb['http_status']} ({prb['error_reason']}).",
                "evidence": f"Probe {prb['probe_id']} at {prb['attempted_at_utc']} -> HTTP {prb['http_status']}.",
                "remediation": "Provision authorized key via Secret Manager / approved store or request municipal API token; do not bypass auth.",
                "blocks_pilot": eid in ("ep-congress-bills", "ep-openstates-ca-bills"),
            })
        elif out == "verified_stale_archived":
            gaps.append({
                "gap_id": f"gap-stale-{eid}",
                "roster_id": None,
                "endpoint_id": eid,
                "category": "stale_archived_endpoint",
                "severity": "medium",
                "summary": f"{eid} is stale/archived (newest_modified={prb['newest_modified_at']}, records={prb['record_count']}).",
                "evidence": f"Probe {prb['probe_id']} -> {prb['error_reason']}.",
                "remediation": "Keep marked stale in data_sources to preserve bill UUIDs; locate replacement clerk platform (e.g., PrimeGov/OnBase/custom portal) before re-enabling.",
                "blocks_pilot": False,
            })
        elif out in ("blocked", "timeout", "http_error", "no_evidence_found"):
            gaps.append({
                "gap_id": f"gap-err-{eid}",
                "roster_id": None,
                "endpoint_id": eid,
                "category": "blocked_or_403" if out == "blocked" else "endpoint_error",
                "severity": "medium",
                "summary": f"{eid} probe failed with outcome={out} (http={prb['http_status']}).",
                "evidence": f"Probe {prb['probe_id']} -> {prb['error_reason']}.",
                "remediation": "Verify official clerk home page and endpoint URL; keep out of confirmed-active totals until resolved.",
                "blocks_pilot": False,
            })
        if ep["unresolved_uses"] and ep["capability"] in ("bills_list", "human_portal"):
            gaps.append({
                "gap_id": f"gap-reuse-{eid}",
                "roster_id": None,
                "endpoint_id": eid,
                "category": "reuse_terms_unresolved",
                "severity": "low",
                "summary": f"Reuse/redistribution/embedding terms unresolved for {eid} (access_mode={ep['access_mode']}).",
                "evidence": f"Unresolved uses: {', '.join(ep['unresolved_uses'])}; reuse_terms_url={ep['reuse_terms_url']}.",
                "remediation": "Publish metadata-plus-link or link-only until municipal/publisher reuse terms are explicitly verified.",
                "blocks_pilot": False,
            })

    # Individual unresolved roster entries (every unmapped roster row accounted for!)
    roster_by_id = {r["roster_id"]: r for r in roster}
    for xw in crosswalk:
        if not xw["body_ids"]:
            r = roster_by_id[xw["roster_id"]]
            gaps.append({
                "gap_id": f"gap-unmapped-{r['roster_id']}",
                "roster_id": r["roster_id"],
                "endpoint_id": None,
                "category": "unmapped_roster_jurisdiction",
                "severity": "high" if any(c in r["cohorts"] for c in ("local_top50_places", "local_county_gt_1m", "state_50_dc")) else "low",
                "summary": f"Roster geography {r['display_name']} ({r['geoid']}, pop {r['population_2025']:,}) has no verified legislative endpoint yet.",
                "evidence": f"Cohorts: {', '.join(r['cohorts'])}; OCD ID verified: {xw['ocd_id']}.",
                "remediation": "Audit official government clerk/legislature home page, identify platform (Legistar/PrimeGov/CivicClerk/OnBase/state portal), and probe read-only before onboarding.",
                "blocks_pilot": False,
            })
    return gaps


def main() -> int:
    parser = argparse.ArgumentParser(description="Run bounded public HTTP probes for UTP Legislative Atlas.")
    parser.add_argument("--repo-root", type=Path, default=Path(__file__).resolve().parents[6])
    parser.add_argument("--out-dir", type=Path, default=Path(__file__).resolve().parents[1])
    args = parser.parse_args()

    out_dir: Path = args.out_dir
    fixtures_dir = out_dir / "fixtures"
    fixtures_dir.mkdir(parents=True, exist_ok=True)

    roster = read_jsonl(out_dir / "roster.jsonl")
    crosswalk = read_jsonl(out_dir / "crosswalk.jsonl")
    xw_by_ocd = {x["ocd_id"]: x for x in crosswalk if x["ocd_id"]}
    roster_by_id = {r["roster_id"]: r for r in roster}

    configured_clients, repo_frozen = parse_configured_legistar(args.repo_root)

    bodies: list[dict[str, Any]] = []
    endpoints: list[dict[str, Any]] = []
    probes: list[dict[str, Any]] = []

    print("1/4 Probing Federal & State official endpoints...")
    probe_federal_and_state(bodies, endpoints, probes, fixtures_dir)

    print(f"2/4 Probing all {len(configured_clients)} configured Legistar clients (matters, bodies, events)...")
    legistar_summary: list[dict[str, Any]] = []
    for idx, cfg in enumerate(configured_clients, 1):
        canonical_ocd = (
            "ocd-division/country:us/state:fl/county:miami-dade"
            if cfg["client"] == "miamidade"
            else cfg["ocd_id"]
        )
        xw = xw_by_ocd[canonical_ocd]
        r = roster_by_id[xw["roster_id"]]
        summary = probe_legistar_client(
            client=cfg["client"],
            name=cfg["name"],
            ocd_id=canonical_ocd,
            roster_id=r["roster_id"],
            level=r["level"],
            state_abbr=r["state_abbr"] or "CA",
            configured=True,
            bodies=bodies,
            endpoints=endpoints,
            probes=probes,
            fixtures_dir=fixtures_dir,
            probe_all_three=True,
        )
        summary["repo_marked_frozen"] = cfg["client"] in repo_frozen
        legistar_summary.append(summary)
        print(
            f"  [{idx:2d}/{len(configured_clients)}] {cfg['client']:<20} "
            f"matters={summary['matters_outcome']:<23} http={str(summary['matters_http']):<4} "
            f"mod={str(summary['newest_mod']):<10} events={summary['events_outcome']} repo_frozen={summary['repo_marked_frozen']}"
        )

    print("3/4 Probing verified priority uncovered local candidates (Philadelphia, Cook County, NYC, LA City, San Diego)...")
    extra_legistar = [
        ("phila", "Philadelphia", "ocd-division/country:us/state:pa/place:philadelphia", "PA", True),
        ("cook-county", "Cook County", "ocd-division/country:us/state:il/county:cook", "IL", True),
        ("nyc", "New York City", "ocd-division/country:us/state:ny/place:new_york", "NY", False),
    ]
    for client, name, ocd_id, st, all3 in extra_legistar:
        xw = xw_by_ocd[ocd_id]
        r = roster_by_id[xw["roster_id"]]
        s = probe_legistar_client(
            client=client,
            name=name,
            ocd_id=ocd_id,
            roster_id=r["roster_id"],
            level=r["level"],
            state_abbr=st,
            configured=False,
            bodies=bodies,
            endpoints=endpoints,
            probes=probes,
            fixtures_dir=fixtures_dir,
            probe_all_three=all3,
        )
        print(f"  [EXTRA] {client:<15} matters={s['matters_outcome']:<23} http={s['matters_http']} mod={s['newest_mod']} events={s['events_outcome']}")

    probe_priority_non_legistar_portals(bodies, endpoints, probes)

    # Link bodies back into crosswalk.jsonl
    bodies_by_roster: dict[str, list[dict[str, Any]]] = {}
    for b in bodies:
        bodies_by_roster.setdefault(b["roster_id"], []).append(b)

    for xw in crosswalk:
        matched = bodies_by_roster.get(xw["roster_id"], [])
        xw["body_ids"] = [b["body_id"] for b in matched]
        if any(b["verification_status"] == "verified_live" for b in matched):
            xw["mapping_status"] = "mapped_verified"
        elif matched or xw["configured_source_slugs"]:
            xw["mapping_status"] = "mapped_configured_retest"
        else:
            xw["mapping_status"] = "unmapped_pending_audit"

    status_rules = build_status_rules()
    probes_by_ep = {p["endpoint_id"]: p for p in probes}
    gaps = build_gaps(roster, crosswalk, endpoints, probes_by_ep)

    print("4/4 Writing JSONL artifacts...")
    write_jsonl(out_dir / "crosswalk.jsonl", crosswalk)
    write_jsonl(out_dir / "bodies.jsonl", bodies)
    write_jsonl(out_dir / "endpoints.jsonl", endpoints)
    write_jsonl(out_dir / "probes.jsonl", probes)
    write_jsonl(out_dir / "status-rules.jsonl", status_rules)
    write_jsonl(out_dir / "gaps.jsonl", gaps)

    print(
        f"DONE: bodies={len(bodies)}, endpoints={len(endpoints)}, probes={len(probes)}, "
        f"status_rules={len(status_rules)}, gaps={len(gaps)}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
