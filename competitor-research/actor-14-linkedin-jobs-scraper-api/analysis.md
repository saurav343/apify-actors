# Actor 14 — Competitor Analysis: `Jobs Scraper for LinkedIn - No Cookies` (`apimaestro/linkedin-jobs-scraper-api`)

**Google Sheet Mapping:** S.No. `14` | Priority `P3.6` | Deadline `2026-12-13` | Category: **Jobs Search**
**Current Portfolio Status (`ENGINEERING_STANDARDS.md`):** `PLANNED` (Live data acquisition assessment: `PARTIAL` / `BLOCKED` — LinkedIn public guest job search pages return limited unauthenticated listings (subject to aggressive IP rate limiting/429s and partial filter support); production-grade commercial parity without authwalls/paid proxies remains constrained under Section 5.)

---

## 1. Identity, Build & Runtime Configuration

| Attribute | Observed Value |
|---|---|
| **Apify Actor ID** | `KE649tixwpoRnZtJJ` |
| **Store URL** | https://apify.com/apimaestro/linkedin-jobs-scraper-api |
| **Latest Build** | `0.1.84` (finished `2026-12-02T23:30:00.703Z`) |
| **Created / Last Modified** | `2024-11-17T14:25:34.335Z` / `2026-12-02T23:30:14.098Z` |
| **Template / Memory Range** | `python-start` / `128`–`1024` MB |
| **Default Run Options** | Memory `128` MB, Timeout `3600` s, `restartOnError=False` |
| **Categories** | `JOBS, AUTOMATION, SOCIAL_MEDIA` |
| **Source Code Hidden** | `True` |

---

## 2. Adoption, Reliability & Public Reviews

| Metric | Value |
|---|---|
| **Total Users** | `5,602` (7d: `75`, 30d: `221`, 90d: `483`) |
| **Total All-Time Runs** | `1,696,056` (Bookmarks: `141`) |
| **30-Day Runs Breakdown** | Total `9,365` — Succeeded `9,362` (**99.97%**), Failed `0`, Aborted `1`, Timed-Out `2` |
| **Review Score & Count** | **`3.73★`** across `8` reviews (5★=6, 4★=0, 3★=1, 2★=0, 1★=1) |

---

## 3. Input Schema Specification (`input-schema.json`)

**Required Fields:** `[]`

| Field | Type | Required | Default / Prefill | Constraints | Description |
|---|---|---|---|---|---|
| `keywords` | `string` | No | `""` | — | Search keywords for jobs. Leave empty to return all jobs (useful with company_id to get a company's full job count). |
| `company_id` | `string` | No | — | — | LinkedIn company ID (e.g., '1035' for Microsoft, '10608457' for Apify). Filters jobs to this company. Use with empty keywords to get the full count of open positions at a company. |
| `location` | `string` | No | `"Worldwide"` | — | Location (e.g., 'United States', 'London'). Leave empty for Worldwide. |
| `page_number` | `integer` | No | `1` | `minimum=1` | Page number for pagination (starts from 1) |
| `remote` | `string` | No | — | `enum=['', 'onsite', 'remote', 'hybrid']` | Filter by workplace type |
| `sort` | `string` | No | — | `enum=['', 'relevant', 'recent']` | Sort order for job listings |
| `date_posted` | `string` | No | — | `enum=['', 'month', 'week', 'day']` | Show results on Past month/week/day |
| `experienceLevel` | `string` | No | — | `enum=['', 'internship', 'entry', 'associate', 'mid_senior', 'director', 'executive']` | Filter by experience level |
| `easy_apply` | `string` | No | — | `enum=['', 'true', 'false']` | Show only LinkedIn Easy Apply jobs |
| `under_10_applicants` | `string` | No | — | `enum=['', 'true', 'false']` | Show only jobs with less than 10 applicants |
| `limit` | `integer` | No | `100` | `minimum=1`, `maximum=100` | Optional: Limit the number of results (1-100) |

**Batch & Pagination Behavior:** Single query with 10 filters (`keywords`, `company_id`, `location`, `remote`, `sort`, `date_posted`, `experienceLevel`, `easy_apply`, `under_10_applicants`); manual `page_number` (`>=1`, default `1`) and `limit` `1`–`100` (default `100`).

---

## 4. Output Schema & Documented Fields

- **Formal Schema Availability:** Output Format JSON in `README.md`; no formal `outputSchema` in `actorDefinition`.
- **Documented / Previewed Output Shape:** `{status, jobsFound, searchParams: {keywords, location_id}, results: [{company, company_url, job_title, job_url, location, remote, posted_at, job_type, is_easy_apply}]}`.
- **Verification Note:** Per `ENGINEERING_STANDARDS.md` Section 1, README output snippets are treated as **unverified competitor claims** until verified against an actual benchmark run output JSON.

---

## 5. Pricing Model & Benchmark Cost Profile

| Pricing Field | Value |
|---|---|
| **Active Pricing Model** | `PAY_PER_EVENT` |
| **Charged Event** | `apify-default-dataset-item` (`job` — `Single job in the default dataset.`) |
| **Unit Price (All Tiers)** | **`$0.005` / item** (`$5.00 / 1,000 items`) |
| **Apify Margin / Min Charge** | `20%` / `minimalMaxTotalChargeUsd: None` |
| **Minimal Controlled Benchmark Run (`1` item)** | **`$0.005`** (set `limit=1` / single identifier + `maxTotalChargeUsd` safety cap) |

---

## 6. Documented Limitations, Discrepancies & Parity Risks

- **Documentation vs Schema mismatch:** README marks `keywords` and `location` as Required Parameters and uses `location_id` in Usage Examples, whereas `input-schema.json` has `required: []`, property name `location` (default `"Worldwide"`), and explicitly allows empty `keywords` with `company_id`.
- **Result count mismatch:** README features say `'Returns 50 most relevant job listings per search'`, while `input-schema.json` allows `limit` `1`–`100` (default `100`).
- `easy_apply` and `under_10_applicants` are typed as `string` enums (`""`, `"true"`, `"false"`) rather than booleans.
- Mid-tier rating (`3.73★` across 8 reviews: 1×1★, 1×3★, 6×5★). Pricing evolved significantly (`$10/mo` -> `FREE` -> `$0.005/run` -> `$0.001/job` -> `$0.005/job`).

---

## 7. Next Steps for Parity Implementation

1. Approve a minimal controlled competitor benchmark run (`<= 1–2` items, `maxTotalChargeUsd <= $0.05`) to capture verified competitor `output.json` and recursively map all actual field types.
2. Resolve `ENGINEERING_STANDARDS.md` Section 5 permitted data-acquisition pathway for **Jobs Search**.
3. Implement shared Pydantic input/output models, validators, and fail-closed error handling aligned with `actor01-profile/` architecture before live cloud benchmarking.
