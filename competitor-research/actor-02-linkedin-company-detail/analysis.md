# Actor 02 — Competitor Analysis: `Company Detail Scraper for LinkedIn (No Cookies)` (`apimaestro/linkedin-company-detail`)

**Google Sheet Mapping:** S.No. `2` | Priority `P1.2` | Deadline `2026-12-10` | Category: **Company Details**
**Current Portfolio Status (`ENGINEERING_STANDARDS.md`):** `PLANNED` (Live data acquisition assessment: `BLOCKED` for unauthenticated live scraping under `ENGINEERING_STANDARDS.md` Section 5 (LinkedIn company pages enforce authwalls/anti-bot controls; no brightdata/paid APIs).)

---

## 1. Identity, Build & Runtime Configuration

| Attribute | Observed Value |
|---|---|
| **Apify Actor ID** | `ipHw77V2NMJPy8sbS` |
| **Store URL** | https://apify.com/apimaestro/linkedin-company-detail |
| **Latest Build** | `0.1.53` (finished `2026-12-02T23:26:15.419Z`) |
| **Created / Last Modified** | `2024-11-24T17:21:21.955Z` / `2026-12-02T23:26:20.953Z` |
| **Template / Memory Range** | `python-start` / `128`–`512` MB |
| **Default Run Options** | Memory `256` MB, Timeout `3600` s, `restartOnError=False` |
| **Categories** | `AUTOMATION, JOBS, SOCIAL_MEDIA` |
| **Source Code Hidden** | `True` |

---

## 2. Adoption, Reliability & Public Reviews

| Metric | Value |
|---|---|
| **Total Users** | `9,217` (7d: `452`, 30d: `737`, 90d: `1,095`) |
| **Total All-Time Runs** | `5,460,936` (Bookmarks: `171`) |
| **30-Day Runs Breakdown** | Total `212,410` — Succeeded `212,337` (**99.97%**), Failed `1`, Aborted `34`, Timed-Out `38` |
| **Review Score & Count** | **`2.96★`** across `23` reviews (5★=20, 4★=0, 3★=0, 2★=0, 1★=3) |

---

## 3. Input Schema Specification (`input-schema.json`)

**Required Fields:** `['identifier']`

| Field | Type | Required | Default / Prefill | Constraints | Description |
|---|---|---|---|---|---|
| `identifier` | `array` | Yes | `["youtube"]` | `minItems=1`, `maxItems=1000`, `uniqueItems=True` | LinkedIn company identifier (name or URL) (e.g., 'google' or 'https://www.linkedin.com/company/google/') |

**Batch & Pagination Behavior:** Batch array `identifier` (`1`–`1000` items, `uniqueItems: true`). No pagination parameters.

---

## 4. Output Schema & Documented Fields

- **Formal Schema Availability:** Partial Output Preview in README (`basic_info`, `stats`, `locations.headquarters`); no formal `outputSchema` in `actorDefinition`.
- **Documented / Previewed Output Shape:** `basic_info.{name, description, website, industries[], specialties[]}`, `stats.{employee_count, follower_count}`, `locations.headquarters.{country, city, state}` (truncated with `...`; README also advertises media logo/cover, funding, verification status, and other locations).
- **Verification Note:** Per `ENGINEERING_STANDARDS.md` Section 1, README output snippets are treated as **unverified competitor claims** until verified against an actual benchmark run output JSON.

---

## 5. Pricing Model & Benchmark Cost Profile

| Pricing Field | Value |
|---|---|
| **Active Pricing Model** | `PAY_PER_EVENT` |
| **Charged Event** | `apify-default-dataset-item` (`result` — `Single result in the default dataset.`) |
| **Unit Price (All Tiers)** | **`$0.005` / item** (`$5.00 / 1,000 items`) |
| **Apify Margin / Min Charge** | `20%` / `minimalMaxTotalChargeUsd: None` |
| **Minimal Controlled Benchmark Run (`1` item)** | **`$0.005`** (set `limit=1` / single identifier + `maxTotalChargeUsd` safety cap) |

---

## 6. Documented Limitations, Discrepancies & Parity Risks

- No output schema or error-item contract documented for nonexistent/invalid company identifiers.
- Lower user rating (`2.96` across 23 reviews: 20 five-star, 3 one-star).
- README accepts company name (`google`), LinkedIn URL, or numeric company ID (`1035`), though schema description only mentions name or URL.

---

## 7. Next Steps for Parity Implementation

1. Approve a minimal controlled competitor benchmark run (`<= 1–2` items, `maxTotalChargeUsd <= $0.05`) to capture verified competitor `output.json` and recursively map all actual field types.
2. Resolve `ENGINEERING_STANDARDS.md` Section 5 permitted data-acquisition pathway for **Company Details**.
3. Implement shared Pydantic input/output models, validators, and fail-closed error handling aligned with `actor01-profile/` architecture before live cloud benchmarking.
