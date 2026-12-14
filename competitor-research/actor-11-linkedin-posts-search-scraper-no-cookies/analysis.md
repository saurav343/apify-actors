# Actor 11 — Competitor Analysis: `Posts Search Scraper for LinkedIn | No Cookies` (`apimaestro/linkedin-posts-search-scraper-no-cookies`)

**Google Sheet Mapping:** S.No. `11` | Priority `P3.3` | Deadline `2026-12-13` | Category: **Posts Search**
**Current Portfolio Status (`ENGINEERING_STANDARDS.md`):** `PLANNED` (Live data acquisition assessment: `BLOCKED` under Section 5 — LinkedIn content search APIs/pages are authenticated and protected against automated scraping.)

---

## 1. Identity, Build & Runtime Configuration

| Attribute | Observed Value |
|---|---|
| **Apify Actor ID** | `5QnEH5N71IK2mFLrP` |
| **Store URL** | https://apify.com/apimaestro/linkedin-posts-search-scraper-no-cookies |
| **Latest Build** | `0.1.47` (finished `2026-12-02T23:34:45.910Z`) |
| **Created / Last Modified** | `2025-04-17T22:06:13.959Z` / `2026-12-02T23:34:52.731Z` |
| **Template / Memory Range** | `python-start` / `128`–`1024` MB |
| **Default Run Options** | Memory `256` MB, Timeout `3600` s, `restartOnError=False` |
| **Categories** | `AUTOMATION, LEAD_GENERATION, AI` |
| **Source Code Hidden** | `True` |

---

## 2. Adoption, Reliability & Public Reviews

| Metric | Value |
|---|---|
| **Total Users** | `24,174` (7d: `641`, 30d: `1,176`, 90d: `2,174`) |
| **Total All-Time Runs** | `4,220,775` (Bookmarks: `260`) |
| **30-Day Runs Breakdown** | Total `117,264` — Succeeded `117,249` (**99.99%**), Failed `1`, Aborted `4`, Timed-Out `10` |
| **Review Score & Count** | **`4.71★`** across `36` reviews (5★=30, 4★=2, 3★=3, 2★=0, 1★=1) |

---

## 3. Input Schema Specification (`input-schema.json`)

**Required Fields:** `[]`

| Field | Type | Required | Default / Prefill | Constraints | Description |
|---|---|---|---|---|---|
| `keyword` | `string` | No | `""` | — | Keyword or phrase to search for in LinkedIn posts. Use double quotes for exact match (e.g., "hiring" OR "growth") |
| `sort_type` | `string` | No | `"relevance"` | `enum=['relevance', 'date_posted']` | Sort results by relevance or date posted |
| `page_number` | `integer` | No | `1` | `minimum=1` | Page number for pagination |
| `date_filter` | `string` | No | `""` | `enum=['', 'past-1h', 'past-24h', 'past-week', 'past-month']` | Filter posts by date range |
| `limit` | `integer` | No | `50` | `minimum=1`, `maximum=50` | Optional: Limit the number of results per page (1-50) |
| `company_urns` | `string` | No | — | — | Filter posts by company URNs (comma-separated, e.g., '1441,1035'). If you don't know the company's urn, you can get from our company_details actor or from post search url |
| `author_company_urns` | `string` | No | — | — | Filter posts by authors from specific companies (comma-separated, e.g., '1035,1441'). If you don't know the company's urn, you can get from our company_details actor |
| `author_industry_urns` | `string` | No | — | — | Filter posts by authors from specific industries (comma-separated, e.g., '43,4'). Industry URNs can be found in url search page after authorIndustry= |
| `author_job_title` | `string` | No | — | — | Filter posts by authors with specific job titles (e.g., 'software engineer', 'data scientist', 'CEO') |
| `member_urns` | `string` | No | — | — | Filter posts by specific LinkedIn members (comma-separated member URNs, e.g., 'ACoAAA8BYqEBCGLg_vT_ca6mMEqkpp9nVffJ3hc,ACoAAAN_ns4B726S_9VIi12uNOrXqJcNVgcnd_Q'). Member URNs can be found in url search page after fromMember= |
| `total_posts` | `integer` | No | — | `minimum=1`, `maximum=10000` | Enable automatic pagination: Set the total number of posts to scrape. This will override manual pagination settings. |

**Batch & Pagination Behavior:** Keyword search + rich filters (`sort_type`, `date_filter`, `company_urns`, `author_company_urns`, `author_industry_urns`, `author_job_title`, `member_urns`). Manual `page_number` (`limit` `1`–`50`/page, default `50`) OR auto-pagination via `total_posts` (`1`–`10000`).

---

## 4. Output Schema & Documented Fields

- **Formal Schema Availability:** `UNVERIFIED` — No JSON output preview in `README.md` and no `outputSchema` in `actorDefinition`.
- **Documented / Previewed Output Shape:** Prose describes post content, reaction counts by type, post URLs, author details, and media attachments.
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

- `required` is `[]`; `keyword` defaults to `""` (allows filter-only searches like `member_urns` or `company_urns`).
- URN filters (`company_urns`, `author_industry_urns`, `member_urns`) require raw numeric/ACo LinkedIn URNs extracted manually or from Company Detail Actor.
- 3rd highest user count (`24,174` users, `4.71★` across 36 reviews).

---

## 7. Next Steps for Parity Implementation

1. Approve a minimal controlled competitor benchmark run (`<= 1–2` items, `maxTotalChargeUsd <= $0.05`) to capture verified competitor `output.json` and recursively map all actual field types.
2. Resolve `ENGINEERING_STANDARDS.md` Section 5 permitted data-acquisition pathway for **Posts Search**.
3. Implement shared Pydantic input/output models, validators, and fail-closed error handling aligned with `actor01-profile/` architecture before live cloud benchmarking.
