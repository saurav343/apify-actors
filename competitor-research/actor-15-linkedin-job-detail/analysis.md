# Actor 15 — Competitor Analysis: `Job Details Scraper for LinkedIn (No Cookies)` (`apimaestro/linkedin-job-detail`)

**Google Sheet Mapping:** S.No. `15` | Priority `P3.7` | Deadline `2026-12-13` | Category: **Job Detail**
**Current Portfolio Status (`ENGINEERING_STANDARDS.md`):** `PLANNED` (Live data acquisition assessment: `PARTIAL` / `BLOCKED` — Public LinkedIn job view pages expose basic title/description/company HTML without login, but `total_views`, `staff_count`, structured `salary_info`, and high-volume batching trigger LinkedIn authwalls/rate-limits.)

---

## 1. Identity, Build & Runtime Configuration

| Attribute | Observed Value |
|---|---|
| **Apify Actor ID** | `39xxtfNEwIEQ1hRiM` |
| **Store URL** | https://apify.com/apimaestro/linkedin-job-detail |
| **Latest Build** | `0.1.48` (finished `2026-12-02T23:29:37.107Z`) |
| **Created / Last Modified** | `2024-11-20T23:20:03.243Z` / `2026-12-02T23:29:41.854Z` |
| **Template / Memory Range** | `python-start` / `128`–`1024` MB |
| **Default Run Options** | Memory `256` MB, Timeout `3600` s, `restartOnError=False` |
| **Categories** | `AUTOMATION, JOBS, LEAD_GENERATION` |
| **Source Code Hidden** | `True` |

---

## 2. Adoption, Reliability & Public Reviews

| Metric | Value |
|---|---|
| **Total Users** | `1,979` (7d: `78`, 30d: `176`, 90d: `302`) |
| **Total All-Time Runs** | `1,448,358` (Bookmarks: `81`) |
| **30-Day Runs Breakdown** | Total `17,997` — Succeeded `17,992` (**99.97%**), Failed `0`, Aborted `2`, Timed-Out `3` |
| **Review Score & Count** | **`5★`** across `4` reviews (5★=4, 4★=0, 3★=0, 2★=0, 1★=0) |

---

## 3. Input Schema Specification (`input-schema.json`)

**Required Fields:** `['job_id']`

| Field | Type | Required | Default / Prefill | Constraints | Description |
|---|---|---|---|---|---|
| `job_id` | `array` | Yes | `["4011051212"]` | `minItems=1`, `maxItems=100`, `uniqueItems=True` | LinkedIn job ID (e.g., '4011051212'). You can find this in job URL or using our LinkedIn Job Search actor |

**Batch & Pagination Behavior:** Batch array `job_id` (`1`–`100` numeric IDs, `uniqueItems: true`, default `["4011051212"]`). No pagination.

---

## 4. Output Schema & Documented Fields

- **Formal Schema Availability:** Output Data JSON in `README.md`; no formal `outputSchema` in `actorDefinition`.
- **Documented / Previewed Output Shape:** `{job_info: {title, description, location, employment_status, experience_level, is_remote_allowed}, company_info: {name, description, staff_count, industries[], logo_url}, salary_info: {min_salary, max_salary, currency_code}, apply_details: {total_applies, total_views, is_easy_apply}}`.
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

- Smallest batch limit in the batch-capable Actors (`maxItems: 100` vs `500`/`1000` elsewhere).
- Schema accepts numeric job IDs rather than full URLs (unlike post/profile/company actors).
- `total_views`, `total_applies`, and `salary_info` may be null/unavailable depending on job posting visibility.

---

## 7. Next Steps for Parity Implementation

1. Approve a minimal controlled competitor benchmark run (`<= 1–2` items, `maxTotalChargeUsd <= $0.05`) to capture verified competitor `output.json` and recursively map all actual field types.
2. Resolve `ENGINEERING_STANDARDS.md` Section 5 permitted data-acquisition pathway for **Job Detail**.
3. Implement shared Pydantic input/output models, validators, and fail-closed error handling aligned with `actor01-profile/` architecture before live cloud benchmarking.
