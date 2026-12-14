# Actor 08 — Competitor Analysis: `Company Posts Batch Scraper for LinkedIn | No Cookies` (`apimaestro/linkedin-company-posts-batch-scraper-no-cookies`)

**Google Sheet Mapping:** S.No. `8` | Priority `P2.4` | Deadline `2026-12-11` | Category: **Company Posts (Batch)**
**Current Portfolio Status (`ENGINEERING_STANDARDS.md`):** `PLANNED` (Live data acquisition assessment: `BLOCKED` under Section 5 — full LinkedIn company post feeds and reaction-type breakdowns are auth-gated/anti-bot protected.)

---

## 1. Identity, Build & Runtime Configuration

| Attribute | Observed Value |
|---|---|
| **Apify Actor ID** | `eUv8d0ndjClMLtT1B` |
| **Store URL** | https://apify.com/apimaestro/linkedin-company-posts-batch-scraper-no-cookies |
| **Latest Build** | `0.1.28` (finished `2026-12-02T23:28:54.879Z`) |
| **Created / Last Modified** | `2025-05-04T23:51:06.386Z` / `2026-12-02T23:29:02.863Z` |
| **Template / Memory Range** | `python-start` / `128`–`1024` MB |
| **Default Run Options** | Memory `128` MB, Timeout `3600` s, `restartOnError=False` |
| **Categories** | `AUTOMATION, DEVELOPER_TOOLS` |
| **Source Code Hidden** | `True` |

---

## 2. Adoption, Reliability & Public Reviews

| Metric | Value |
|---|---|
| **Total Users** | `884` (7d: `49`, 30d: `95`, 90d: `189`) |
| **Total All-Time Runs** | `329,875` (Bookmarks: `35`) |
| **30-Day Runs Breakdown** | Total `20,745` — Succeeded `20,743` (**99.99%**), Failed `1`, Aborted `1`, Timed-Out `0` |
| **Review Score & Count** | **`5★`** across `1` reviews (5★=1, 4★=0, 3★=0, 2★=0, 1★=0) |

---

## 3. Input Schema Specification (`input-schema.json`)

**Required Fields:** `['company_names']`

| Field | Type | Required | Default / Prefill | Constraints | Description |
|---|---|---|---|---|---|
| `company_names` | `array` | Yes | prefill: `["microsoft", "google", "https://www.linkedin.com/company/meta/"]` | `minItems=1`, `maxItems=1000`, `uniqueItems=True` | List of LinkedIn company names. You can use either: - Company names (e.g., 'microsoft', 'google') - Company page URLs (e.g., 'https://www.linkedin.com/company/microsoft') - Comma-separated values will be split automatically |
| `limit` | `integer` | No | `100` | `minimum=1`, `maximum=100` | Limit the number of posts returned per company (1-100) |

**Batch & Pagination Behavior:** Batch array `company_names` (`1`–`1000` items, `uniqueItems: true`; README notes comma-separated values split automatically, up to 10 concurrent companies). `limit` `1`–`100` posts per company (default `100`). No `page_number` or `total_posts`.

---

## 4. Output Schema & Documented Fields

- **Formal Schema Availability:** `UNVERIFIED` — No JSON output preview in `README.md` and no `outputSchema` in `actorDefinition`.
- **Documented / Previewed Output Shape:** Prose mentions recent posts/activity, post content, reaction counts by type, post URLs, and media attachments (images, articles, etc.).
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

- Capped at `100` posts per company with no pagination beyond the first page.
- Default `limit: 100` across a 3-company prefill could emit up to 300 posts (`$1.50` at `$0.005/item`).

---

## 7. Next Steps for Parity Implementation

1. Approve a minimal controlled competitor benchmark run (`<= 1–2` items, `maxTotalChargeUsd <= $0.05`) to capture verified competitor `output.json` and recursively map all actual field types.
2. Resolve `ENGINEERING_STANDARDS.md` Section 5 permitted data-acquisition pathway for **Company Posts (Batch)**.
3. Implement shared Pydantic input/output models, validators, and fail-closed error handling aligned with `actor01-profile/` architecture before live cloud benchmarking.
