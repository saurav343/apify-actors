"""Isolated, bounded proof-of-concept for CAP-01 data acquisition R&D.

Constraints enforced:
- No proxies
- No authentication, cookies, or LinkedIn credentials
- No CAPTCHA / HTTP 999 / authwall bypass or evasion
- No User-Agent or browser spoofing
- Timeout <= 10.0 seconds per request
- Max 1 retry on transient transport errors only; stop immediately on 999 / 403 / 429 / authwall / challenge
"""

from __future__ import annotations

import json
import re
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from bs4 import BeautifulSoup
import httpx

OUTPUT_PATH = Path(__file__).resolve().parent / "poc-results.json"
TIMEOUT_SECONDS = 10.0
HONEST_USER_AGENT = "apify-actors-rd-poc/1.0 (python-httpx; bounded-10s; no-bypass)"

# Single public executive profile slug used strictly for structural guest-HTML diagnostics;
# all personal names, titles, and slugs are redacted before persisting results.
TEST_PROFILE_SLUG = "satyanadella"
LINKEDIN_TEST_URL = f"https://www.linkedin.com/in/{TEST_PROFILE_SLUG}"
LINKEDIN_ROBOTS_URL = "https://www.linkedin.com/robots.txt"
COMMON_CRAWL_COLLINFO_URL = "https://index.commoncrawl.org/collinfo.json"
WAYBACK_CDX_URL = "https://web.archive.org/cdx/search/cdx"
WIKIDATA_SPARQL_URL = "https://query.wikidata.org/sparql"

SENSITIVE_HEADERS = {"set-cookie", "authorization", "cookie", "x-api-key"}
RELEVANT_HEADER_ALLOWLIST = {
    "content-type",
    "content-length",
    "location",
    "server",
    "cache-control",
    "retry-after",
    "x-li-fabric",
    "x-li-pop",
    "x-li-proto",
    "x-li-uuid",
    "cf-ray",
    "x-cache",
}


def sanitize_headers(headers: httpx.Headers) -> dict[str, str]:
    """Return non-sensitive response headers and cookie names only."""
    sanitized: dict[str, str] = {}
    for key, value in headers.items():
        lower = key.lower()
        if lower == "set-cookie":
            cookie_names = [
                part.split("=", 1)[0].strip()
                for part in headers.get_list("set-cookie")
                if "=" in part
            ]
            sanitized["set-cookie-names"] = ", ".join(cookie_names)
        elif lower in RELEVANT_HEADER_ALLOWLIST or lower.startswith("x-li-"):
            if lower not in SENSITIVE_HEADERS:
                sanitized[lower] = value
    return sanitized


def redact_text(text: str) -> str:
    """Redact profile slugs and personal names from recorded strings."""
    redacted = re.sub(
        r"(linkedin\.com/in/)[^/?#\"'\s]+",
        r"\1[REDACTED]",
        text,
        flags=re.IGNORECASE,
    )
    redacted = re.sub(re.escape(TEST_PROFILE_SLUG), "[REDACTED]", redacted, flags=re.IGNORECASE)
    redacted = re.sub(r"Satya\s+Nadella", "[REDACTED_NAME]", redacted, flags=re.IGNORECASE)
    return redacted


def collect_jsonld_schema_summary(obj: Any, prefix: str = "") -> list[str]:
    """Collect sorted unique key paths from JSON-LD objects without personal values."""
    keys: set[str] = set()
    if isinstance(obj, dict):
        for k, v in obj.items():
            path = f"{prefix}.{k}" if prefix else str(k)
            keys.add(path)
            keys.update(collect_jsonld_schema_summary(v, path))
    elif isinstance(obj, list):
        for item in obj[:5]:
            keys.update(collect_jsonld_schema_summary(item, f"{prefix}[]"))
    return sorted(keys)


def fetch_once(
    client: httpx.Client,
    url: str,
    *,
    params: dict[str, Any] | None = None,
    headers: dict[str, str] | None = None,
    follow_redirects: bool = False,
    max_retries: int = 1,
) -> tuple[httpx.Response | None, str | None, int]:
    """Execute a bounded HTTP GET with retry only on transient transport errors."""
    attempts = 0
    while True:
        attempts += 1
        try:
            resp = client.get(
                url,
                params=params,
                headers=headers,
                follow_redirects=follow_redirects,
            )
            return resp, None, attempts
        except (httpx.TimeoutException, httpx.TransportError) as exc:
            if attempts > max_retries:
                return None, f"{type(exc).__name__}: {exc}", attempts


def inspect_guest_html_structure(html: str) -> dict[str, Any]:
    """Extract purely structural diagnostics (no PII) from a LinkedIn HTML payload."""
    soup = BeautifulSoup(html, "html.parser")
    lower_html = html.lower()

    title_text = soup.title.get_text(" ", strip=True) if soup.title else ""
    is_authwall_page = any(
        marker in title_text.lower()
        for marker in ("sign in", "join linkedin", "authwall", "security verification")
    )

    # Check context where 'captcha' appears (config/script vs actual challenge interstitial)
    captcha_contexts = []
    for match in re.finditer(r"captcha", lower_html):
        start = max(0, match.start() - 40)
        end = min(len(html), match.end() + 40)
        snippet = re.sub(r"\s+", " ", html[start:end]).strip()
        captcha_contexts.append(redact_text(snippet))
        if len(captcha_contexts) >= 3:
            break

    # Extract JSON-LD schema types and key paths only (no personal text values)
    jsonld_blocks: list[dict[str, Any]] = []
    for script in soup.find_all("script", attrs={"type": "application/ld+json"}):
        raw_json = script.string or script.get_text()
        if not raw_json:
            continue
        try:
            parsed = json.loads(raw_json)
            graph = parsed.get("@graph") if isinstance(parsed, dict) and "@graph" in parsed else parsed
            types: list[str] = []
            if isinstance(graph, list):
                for node in graph:
                    if isinstance(node, dict) and "@type" in node:
                        types.append(str(node["@type"]))
            elif isinstance(graph, dict) and "@type" in graph:
                types.append(str(graph["@type"]))
            jsonld_blocks.append(
                {
                    "schema_types": sorted(set(types)),
                    "key_paths": collect_jsonld_schema_summary(parsed),
                }
            )
        except json.JSONDecodeError:
            jsonld_blocks.append({"parse_error": "invalid_jsonld"})

    # Check section headings and authwall/sign-in prompts in DOM
    section_classes = []
    for sec in soup.find_all("section"):
        cls = " ".join(sec.get("class", []))
        data_sec = sec.get("data-section")
        if data_sec or cls:
            section_classes.append(f"{data_sec or ''}|{cls}".strip("|"))

    has_email_present = bool(re.search(r"[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}", html))
    has_member_urn = "urn:li:person:" in lower_html or "fsd_profile:" in lower_html
    has_join_or_signin_cta = (
        "sign in to view" in lower_html
        or "join to view" in lower_html
        or "authwall" in lower_html
        or "sign-in-modal" in lower_html
    )

    return {
        "title_pattern": redact_text(title_text)[:120] if title_text else None,
        "is_interstitial_authwall_title": is_authwall_page,
        "captcha_token_count_in_html": len(re.findall(r"captcha", lower_html)),
        "captcha_sample_contexts_redacted": captcha_contexts,
        "jsonld_block_count": len(jsonld_blocks),
        "jsonld_schemas": jsonld_blocks,
        "observed_section_identifiers": section_classes[:25],
        "has_join_or_signin_cta_in_html": has_join_or_signin_cta,
        "has_member_urn_in_html": has_member_urn,
        "has_email_pattern_in_html": has_email_present,
    }


def test_linkedin_direct(client: httpx.Client) -> dict[str, Any]:
    """Send one standard unauthenticated GET to a public LinkedIn URL and stop immediately on block."""
    result: dict[str, Any] = {
        "target_url_pattern": "https://www.linkedin.com/in/[REDACTED]",
        "method": "GET",
        "follow_redirects": False,
        "retries_attempted_on_block": 0,
    }
    resp, err, attempts = fetch_once(
        client,
        LINKEDIN_TEST_URL,
        headers={"User-Agent": HONEST_USER_AGENT, "Accept": "text/html,application/xhtml+xml"},
        follow_redirects=False,
        max_retries=0,
    )
    result["attempts"] = attempts
    if err or resp is None:
        result["error"] = err or "No response received"
        return result

    location = resp.headers.get("location", "")
    result["status_code"] = resp.status_code
    result["reason_phrase"] = resp.reason_phrase
    result["headers"] = sanitize_headers(resp.headers)
    if location:
        result["redirect_location_redacted"] = redact_text(location)
    result["response_bytes"] = len(resp.content)

    is_999 = resp.status_code == 999
    is_redirect_wall = any(
        tok in location.lower() for tok in ("authwall", "/login", "checkpoint")
    )
    result["detected_http_999"] = is_999
    result["detected_redirect_authwall"] = is_redirect_wall

    if resp.status_code == 200 and resp.text:
        structure = inspect_guest_html_structure(resp.text)
        result["guest_html_structure"] = structure
        result["stopped_immediately_on_wall"] = bool(
            structure["is_interstitial_authwall_title"]
        )
    else:
        result["stopped_immediately_on_wall"] = bool(
            is_999 or is_redirect_wall or resp.status_code in {401, 403, 429}
        )

    return result


def test_linkedin_robots(client: httpx.Client) -> dict[str, Any]:
    """Fetch LinkedIn robots.txt once (stop immediately if blocked) to inspect bot rules."""
    result: dict[str, Any] = {"url": LINKEDIN_ROBOTS_URL}
    resp, err, attempts = fetch_once(
        client,
        LINKEDIN_ROBOTS_URL,
        headers={"User-Agent": HONEST_USER_AGENT},
        follow_redirects=False,
        max_retries=0,
    )
    result["attempts"] = attempts
    if err or resp is None:
        result["error"] = err or "No response"
        return result

    result["status_code"] = resp.status_code
    result["headers"] = sanitize_headers(resp.headers)
    if resp.status_code == 200:
        lines = resp.text.splitlines()
        result["total_lines"] = len(lines)
        relevant: list[str] = []
        capture = False
        for line in lines:
            stripped = line.strip()
            lower = stripped.lower()
            if lower.startswith("user-agent:"):
                agent = stripped.split(":", 1)[1].strip()
                capture = agent in {"*", "CCBot", "ia_archiver", "GPTBot", "Googlebot"}
                if capture:
                    relevant.append(stripped)
            elif capture:
                if not stripped:
                    relevant.append("")
                    capture = False
                elif len(relevant) < 120:
                    relevant.append(stripped)
        result["key_user_agent_rules_excerpt"] = relevant[:80]
    else:
        result["body_summary"] = redact_text(resp.text[:300])
    return result


def query_cdx_endpoint(
    client: httpx.Client,
    cdx_api: str,
    label: str,
    params: dict[str, Any],
) -> dict[str, Any]:
    """Run one bounded Common Crawl CDX lookup and redact all profile slugs."""
    probe: dict[str, Any] = {
        "label": label,
        "cdx_endpoint": cdx_api,
        "query_params_redacted": {
            k: redact_text(str(v)) for k, v in params.items()
        },
    }
    cdx_resp, cdx_err, cdx_attempts = fetch_once(
        client,
        cdx_api,
        params=params,
        headers={"User-Agent": HONEST_USER_AGENT},
        follow_redirects=True,
        max_retries=1,
    )
    probe["attempts"] = cdx_attempts
    if cdx_err or cdx_resp is None:
        probe["error"] = cdx_err or "No response"
        return probe

    probe["status_code"] = cdx_resp.status_code
    probe["headers"] = sanitize_headers(cdx_resp.headers)
    lines = [line.strip() for line in cdx_resp.text.splitlines() if line.strip()]
    if cdx_resp.status_code == 200 and lines:
        records = []
        status_counts: Counter[str] = Counter()
        mime_counts: Counter[str] = Counter()
        for line in lines:
            try:
                rec = json.loads(line)
            except json.JSONDecodeError:
                continue
            if "message" in rec and len(rec) == 1:
                probe["api_message"] = redact_text(str(rec["message"]))
                continue
            status_val = str(rec.get("status", "unknown"))
            mime_val = str(rec.get("mime", "unknown"))
            status_counts[status_val] += 1
            mime_counts[mime_val] += 1
            records.append(
                {
                    "url_redacted": redact_text(str(rec.get("url", ""))),
                    "timestamp": rec.get("timestamp"),
                    "status": status_val,
                    "mime": mime_val,
                    "length": rec.get("length"),
                }
            )
        probe["record_count"] = len(records)
        probe["observed_captured_status_counts"] = dict(status_counts)
        probe["observed_mime_counts"] = dict(mime_counts)
        probe["sample_records_redacted"] = records[:5]
    else:
        probe["record_count"] = 0
        probe["body_summary"] = redact_text(cdx_resp.text[:300])
    return probe


def test_common_crawl(client: httpx.Client) -> dict[str, Any]:
    """Query Common Crawl collinfo and CDX index for LinkedIn /in/ profile captures."""
    output: dict[str, Any] = {
        "collinfo_url": COMMON_CRAWL_COLLINFO_URL,
        "probes": [],
    }
    resp, err, attempts = fetch_once(
        client,
        COMMON_CRAWL_COLLINFO_URL,
        headers={"User-Agent": HONEST_USER_AGENT},
        follow_redirects=True,
        max_retries=1,
    )
    output["collinfo_attempts"] = attempts
    if err or resp is None:
        output["collinfo_error"] = err or "No response"
        return output

    output["collinfo_status_code"] = resp.status_code
    if resp.status_code != 200:
        output["collinfo_error"] = f"HTTP {resp.status_code}"
        return output

    collections = resp.json()
    output["total_collections_available"] = len(collections)
    if not collections:
        output["collinfo_error"] = "Empty collections list"
        return output

    latest = collections[0]
    output["latest_collection"] = {
        "id": latest.get("id"),
        "name": latest.get("name"),
        "cdx_api": latest.get("cdx-api"),
    }

    cdx_api = latest.get("cdx-api")
    if cdx_api:
        output["probes"].append(
            query_cdx_endpoint(
                client,
                cdx_api,
                "latest_specific_public_profile",
                {"url": LINKEDIN_TEST_URL, "output": "json", "limit": "5"},
            )
        )
        output["probes"].append(
            query_cdx_endpoint(
                client,
                cdx_api,
                "latest_prefix_linkedin_in_status200",
                {
                    "url": "https://www.linkedin.com/in/",
                    "matchType": "prefix",
                    "filter": "status:200",
                    "output": "json",
                    "limit": "5",
                },
            )
        )
        output["probes"].append(
            query_cdx_endpoint(
                client,
                cdx_api,
                "latest_linkedin_robots_txt",
                {"url": LINKEDIN_ROBOTS_URL, "output": "json", "limit": "5"},
            )
        )

    # Also probe one older 2024 collection if available for historical comparison
    older_2024 = next(
        (c for c in collections if str(c.get("id", "")).startswith("CC-MAIN-2024-")),
        None,
    )
    if older_2024 and older_2024.get("cdx-api"):
        output["older_comparison_collection"] = {
            "id": older_2024.get("id"),
            "name": older_2024.get("name"),
            "cdx_api": older_2024.get("cdx-api"),
        }
        output["probes"].append(
            query_cdx_endpoint(
                client,
                older_2024["cdx-api"],
                "older_2024_specific_public_profile",
                {"url": LINKEDIN_TEST_URL, "output": "json", "limit": "5"},
            )
        )

    return output


def test_wayback_cdx(client: httpx.Client) -> dict[str, Any]:
    """Query Wayback Machine CDX API for LinkedIn /in/ profile availability."""
    probe: dict[str, Any] = {
        "endpoint": WAYBACK_CDX_URL,
        "query_url_redacted": "https://www.linkedin.com/in/[REDACTED]",
        "subqueries": [],
    }
    for label, extra in [
        ("any_status", {}),
        ("status_200_only", {"filter": "statuscode:200"}),
    ]:
        sub: dict[str, Any] = {"label": label}
        params = {
            "url": LINKEDIN_TEST_URL,
            "output": "json",
            "limit": "5",
            "fl": "timestamp,original,statuscode,mimetype",
            **extra,
        }
        resp, err, attempts = fetch_once(
            client,
            WAYBACK_CDX_URL,
            params=params,
            headers={"User-Agent": HONEST_USER_AGENT},
            follow_redirects=True,
            max_retries=1,
        )
        sub["attempts"] = attempts
        if err or resp is None:
            sub["error"] = err or "No response"
            probe["subqueries"].append(sub)
            continue

        sub["status_code"] = resp.status_code
        sub["headers"] = sanitize_headers(resp.headers)
        if resp.status_code == 200:
            try:
                rows = resp.json()
                if isinstance(rows, list) and len(rows) > 1:
                    sub["record_count"] = len(rows) - 1
                    sub["columns"] = rows[0]
                    sub["sample_rows_redacted"] = [
                        [redact_text(str(cell)) for cell in row] for row in rows[1:6]
                    ]
                else:
                    sub["record_count"] = 0
                    sub["raw_json"] = rows
            except json.JSONDecodeError:
                sub["record_count"] = 0
                sub["body_summary"] = redact_text(resp.text[:300])
        else:
            sub["body_summary"] = redact_text(resp.text[:300])
        probe["subqueries"].append(sub)
    return probe


def test_wikidata_p6634(client: httpx.Client) -> dict[str, Any]:
    """Query Wikidata SPARQL once to observe endpoint access/policy behavior."""
    sparql = (
        "SELECT (COUNT(DISTINCT ?item) AS ?humans_with_p6634) "
        "WHERE { ?item wdt:P31 wd:Q5; wdt:P6634 ?li. }"
    )
    probe: dict[str, Any] = {
        "endpoint": WIKIDATA_SPARQL_URL,
        "property": "P6634 (LinkedIn personal profile ID)",
    }
    resp, err, attempts = fetch_once(
        client,
        WIKIDATA_SPARQL_URL,
        params={"query": sparql, "format": "json"},
        headers={
            "User-Agent": HONEST_USER_AGENT,
            "Accept": "application/sparql-results+json",
        },
        follow_redirects=True,
        max_retries=0,
    )
    probe["attempts"] = attempts
    if err or resp is None:
        probe["error"] = err or "No response"
        return probe

    probe["status_code"] = resp.status_code
    probe["headers"] = sanitize_headers(resp.headers)
    probe["body_summary"] = redact_text(resp.text[:300])
    return probe


def main() -> None:
    started_at = datetime.now(timezone.utc).isoformat()
    timeout = httpx.Timeout(TIMEOUT_SECONDS)

    with httpx.Client(timeout=timeout, trust_env=False) as client:
        linkedin_direct = test_linkedin_direct(client)
        linkedin_robots = (
            test_linkedin_robots(client)
            if not linkedin_direct.get("detected_http_999")
            else {"skipped": "Skipped because profile probe already triggered HTTP 999."}
        )
        common_crawl = test_common_crawl(client)
        wayback_cdx = test_wayback_cdx(client)
        wikidata = test_wikidata_p6634(client)

    results = {
        "metadata": {
            "executed_at_utc": started_at,
            "script": "research/data-acquisition/poc/run_poc.py",
            "timeout_seconds": TIMEOUT_SECONDS,
            "user_agent": HONEST_USER_AGENT,
            "proxies_used": False,
            "auth_cookies_used": False,
            "bypass_attempted": False,
            "cost_usd": "$0.00",
        },
        "tests": {
            "linkedin_unauthenticated_http_get": linkedin_direct,
            "linkedin_robots_txt": linkedin_robots,
            "common_crawl_cdx_index": common_crawl,
            "wayback_machine_cdx_api": wayback_cdx,
            "wikidata_p6634_sparql": wikidata,
        },
        "limitations": [
            "Unauthenticated HTTP GET without cookies, proxies, or User-Agent spoofing.",
            "Single-profile guest probe reflects only one high-profile public executive page, not general LinkedIn coverage or rate-limit durability.",
            "Stopped immediately upon HTTP 999 / authwall / challenge without circumvention.",
            "No paid third-party data APIs or Bright Data services queried.",
        ],
    }

    OUTPUT_PATH.write_text(json.dumps(results, indent=2), encoding="utf-8")
    print(f"Wrote PoC results to {OUTPUT_PATH}")
    print(json.dumps(results, indent=2))


if __name__ == "__main__":
    main()
