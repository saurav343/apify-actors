# Actor 04 — Competitor Analysis: `Companies Search Scraper for LinkedIn | No Cookies` (`apimaestro/linkedin-companies-search-scraper`)

**Google Sheet Mapping:** S.No. `4` | Priority `P1.4` | Deadline `2026-12-10` | Category: **Company Search**
**Current Portfolio Status (`ENGINEERING_STANDARDS.md`):** `PLANNED` (Live data acquisition assessment: `BLOCKED` under Section 5 — LinkedIn company directory search is auth-gated/anti-bot protected; public search snippets do not reliably expose `company_id` + filters.)

---

## 1. Identity, Build & Runtime Configuration

| Attribute | Observed Value |
|---|---|
| **Apify Actor ID** | `QwLfX9hYQXhA84LY3` |
| **Store URL** | https://apify.com/apimaestro/linkedin-companies-search-scraper |
| **Latest Build** | `0.1.14` (finished `2026-12-02T23:25:35.757Z`) |
| **Created / Last Modified** | `2025-05-17T20:30:36.820Z` / `2026-12-02T23:25:42.410Z` |
| **Template / Memory Range** | `python-start` / `128`–`1024` MB |
| **Default Run Options** | Memory `128` MB, Timeout `3600` s, `restartOnError=False` |
| **Categories** | `AUTOMATION, LEAD_GENERATION, SOCIAL_MEDIA` |
| **Source Code Hidden** | `True` |

---

## 2. Adoption, Reliability & Public Reviews

| Metric | Value |
|---|---|
| **Total Users** | `2,149` (7d: `27`, 30d: `67`, 90d: `151`) |
| **Total All-Time Runs** | `571,800` (Bookmarks: `39`) |
| **30-Day Runs Breakdown** | Total `8,681` — Succeeded `8,679` (**99.98%**), Failed `0`, Aborted `0`, Timed-Out `2` |
| **Review Score & Count** | **`4.98★`** across `6` reviews (5★=5, 4★=0, 3★=0, 2★=0, 1★=1) |

---

## 3. Input Schema Specification (`input-schema.json`)

**Required Fields:** `['keyword']`

| Field | Type | Required | Default / Prefill | Constraints | Description |
|---|---|---|---|---|---|
| `keyword` | `string` | Yes | `"tech"` | — | Keyword or phrase to search for LinkedIn companies (e.g., 'tech', 'software') |
| `page_number` | `integer` | No | `1` | `minimum=1` | Page number for pagination |
| `location_ids` | `string` | No | — | — | Filter companies by location IDs (comma-separated, e.g., '106693272,103644278'). See Information page for how to find location IDs. |
| `industry_ids` | `string` | No | — | — | Filter companies by industry IDs (comma-separated, e.g., '6,4'). See Information page for how to find industry IDs. |
| `company_sizes` | `array` | No | — | `uniqueItems=True` | Filter companies by employee count ranges (select one or multiple) |
| `limit` | `integer` | No | `50` | `minimum=1`, `maximum=50` | Optional: Limit the number of results (1-50) |

**Batch & Pagination Behavior:** Manual pagination via `page_number` (`>=1`, default `1`); `limit` `1`–`50` (default `50`) companies per page.

---

## 4. Output Schema & Documented Fields

- **Formal Schema Availability:** `UNVERIFIED` — No JSON output preview in `README.md` and no `outputSchema` in `actorDefinition`.
- **Documented / Previewed Output Shape:** Prose explicitly names `company_id` (for chaining into `linkedin-company-detail`) plus company name, description, industry, location, follower counts, company URL, and logo URL.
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

- `location_ids` and `industry_ids` require users to manually copy LinkedIn numeric `geoId` and `industryIds` from browser search URLs.
- Hard cap of `50` results per page with no automatic multi-page crawling option.
- `company_sizes` uses fixed string enum labels (`1-10 employees` ... `10,001+ employees`).

---

## 7. Next Steps for Parity Implementation

1. Approve a minimal controlled competitor benchmark run (`<= 1–2` items, `maxTotalChargeUsd <= $0.05`) to capture verified competitor `output.json` and recursively map all actual field types.
2. Resolve `ENGINEERING_STANDARDS.md` Section 5 permitted data-acquisition pathway for **Company Search**.
3. Implement shared Pydantic input/output models, validators, and fail-closed error handling aligned with `actor01-profile/` architecture before live cloud benchmarking.
