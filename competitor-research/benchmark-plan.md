# Competitor Benchmark Plan — Remaining 19 API Maestro Actors (Actors 02–20)

**Execution update:** Use the [Tier 2 plan](public-research/benchmark-plan.md) for authorized payloads and per-case caps, and the [canonical ledger](public-research/benchmark-results.csv) for all reservations and charges. The example payloads preserved below are research notes.

**Pre-Benchmark Status:** `PLANNED` (no paid runs executed during research phase).
**Actor 01 Reference:** Already benchmarked at `$0.005000` (Run `Y6hzd89MsikEKb7Ii`, see [`../actor-01/evidence/cost-report.md`](../actor-01/evidence/cost-report.md)).

---

## 1. `$1.00` Budget Analysis & Cost Scenarios

All 19 remaining Actors bill strictly via `PAY_PER_EVENT` on **`apify-default-dataset-item`** (`$0.005/item` for 17 Actors; **`$0.010/item` for Actors 06 and 07**) with **$0.00 actor-start fee** and `minimalMaxTotalChargeUsd: null`. Therefore, **run cost is directly controlled by `limit` / `max_profiles` / `max_employees` / array length — EXCEPT for the trap of running schema defaults**.

| Budget Scenario (Remaining 19 Actors) | Total Runs | Estimated Cost (USD) | Within `$1.00` Budget? | Notes |
|---|---|---|---|---|
| **Tier 1 — Ultra-Lean (`1` item/run, 1 run/Actor)** | 19 | **`$0.105`** | **Yes** (`$0.895` left) | 1 valid item per Actor (`17×$0.005 + 2×$0.010`) |
| **Tier 1 — Ultra-Lean (`1` item/run, 2 runs/Actor)** | 38 | **`$0.210`** | **Yes** (`$0.790` left) | 2 minimal valid runs per Actor |
| **Tier 2 — Recommended Controlled Plan (1 run/Actor)** | 19 | **`$0.210`** | **Yes** (`$0.790` left) | 2 items per Actor on Run 1 (covers batch/list array shapes) |
| **Tier 2 — Recommended Controlled Plan (2 runs/Actor)** | 38 | **`$0.285`** (worst: **`$0.325`**) | **Yes (`$0.715`–`$0.675` buffer)** | Run 1 (`2` items valid/batch) + Run 2 (`1` item Page-2/filter OR invalid input returning `0`–`1` items) |
| **UNSAFE — Schema Defaults / UI Prefills (1 run/Actor)** | 19 | **`$11.045`** | **NO (`11.0×` over budget)** | Default `limit=50/100`, `max_profiles=100`, `max_employees=100` (`$1.00` on Actor 07 alone!) |
| **UNSAFE — Schema Defaults / UI Prefills (2 runs/Actor)** | 38 | **`$22.090`** | **NO (`22.1×` over budget)** | Blows `$1.00` budget on the first 2–3 Actors |

### Budget enforcement update

The Tier 2 expected cost is $0.285. The $0.325 scenario is a higher modeled event count. Using $0.05 per run for 38 cases would allow up to $1.90. The latest plan caps individual cases at $0.01–$0.03, with a $0.63 sum of caps. Before each submission, require settled Tier 2 charges plus existing reservations plus the proposed cap to stay at or below $1.00. Keep pending and ambiguous charges reserved until reconciled. [Tier 2 execution and budget controls](public-research/benchmark-plan.md#budget-and-run-caps)

## 2. Research examples and original cost assumptions (Actors 02–20)

| # | Actor | Unit Price | Run 1 Valid Input (`limit=1..2` / 2-item batch) | Invalid / Negative Input Case | Limits, Pagination & Batch Check (Run 2) | Tier 1 (1 Run) | Tier 2 Run 1 | Tier 2 (2 Runs Expected / Worst) | Default Trap (1 Run) |
|---|---|---|---|---|---|---|---|---|---|
| 02 | `apimaestro/linkedin-company-detail` | `$0.005` | `{"identifier": ["google", "https://www.linkedin.com/company/microsoft/"]}` | `{"identifier": ["this-company-does-not-exist-999999"]}` | No pagination; batch `maxItems=1000`. Verify slug + URL + numeric ID (`1035`) normalization. | `$0.005` | `$0.010` | `$0.010` (`$0.015`) | `$0.005` |
| 03 | `apimaestro/linkedin-profile-search-scraper` | `$0.005` | `{"firstname": "Satya", "lastname": "Nadella", "max_profiles": 2, "include_email": false}` | `{"firstname": "", "lastname": "", "location": "", "current_job_title": "", "max_profiles": 1}` | `max_profiles` (`1`–`5000`, default `100`); no `page_number`. Run 2 tests `max_profiles=1` with `current_job_title='Software Engineer'`, `location='United States'`, `include_email=true`. | `$0.005` | `$0.010` | `$0.015` (`$0.015`) | `$0.500` |
| 04 | `apimaestro/linkedin-companies-search-scraper` | `$0.005` | `{"keyword": "software", "page_number": 1, "limit": 2}` | `{"keyword": "zzzzzznonexistentcorp999999", "page_number": 1, "limit": 1}` | Manual `page_number` (`>=1`), `limit` (`1`–`50`). Run 2 tests `page_number=2`, `company_sizes=['1001-5000 employees']`, `limit=1`. | `$0.005` | `$0.010` | `$0.015` (`$0.015`) | `$0.250` |
| 05 | `apimaestro/linkedin-profile-batch-scraper-no-cookies-required` | `$0.005` | `{"usernames": ["satyanadella", "https://www.linkedin.com/in/neal-mohan/"], "includeEmail": false}` | `{"usernames": ["nonexistent-profile-xyz-999999"], "includeEmail": true}` | No pagination; batch `maxItems=1000`. Verifies whether dataset emits 1 wrapper item (`results` map) or N flat profile items. | `$0.005` | `$0.010` | `$0.010` (`$0.015`) | `$0.005` |
| 06 | `apimaestro/linkedin-profile-full-sections-scraper` | `$0.010` | `{"usernames": ["neal-mohan", "satyanadella"], "includeEmail": false}` | `{"usernames": ["nonexistent-profile-xyz-999999"], "includeEmail": false}` | No pagination; batch `maxItems=500`. Run 2 tests `usernames=['satyanadella']`, `locale='es-ES'` (or invalid handle if prioritizing negative test). | `$0.010` | `$0.020` | `$0.030` (`$0.030`) | `$0.020` |
| 07 | `apimaestro/linkedin-company-employees-scraper-no-cookies` | `$0.010` | `{"identifier": "google", "max_employees": 2}` | `{"identifier": "this-company-does-not-exist-999999", "max_employees": 1}` | `max_employees` (`>=1`, unbounded max, default `100`). Run 2 tests boolean `job_title='"Software Engineer" -intern'`, `max_employees=1`. | `$0.010` | `$0.020` | `$0.030` (`$0.030`) | `$1.000` |
| 08 | `apimaestro/linkedin-company-posts-batch-scraper-no-cookies` | `$0.005` | `{"company_names": ["microsoft", "google"], "limit": 1}` | `{"company_names": ["this-company-does-not-exist-999999"], "limit": 1}` | No `page_number`; `limit` (`1`–`100` posts/company). Run 2 tests mixed valid URL + nonexistent slug (`['https://www.linkedin.com/company/meta/', 'nonexistent-co-999999']`, `limit=1`). | `$0.005` | `$0.010` | `$0.010` (`$0.020`) | `$1.500` |
| 09 | `apimaestro/linkedin-profile-posts` | `$0.005` | `{"username": "satyanadella", "page_number": 1, "limit": 2}` | `{"username": "nonexistent-profile-xyz-999999", "page_number": 1, "limit": 1}` | Manual `page_number` + `pagination_token`, OR `total_posts` (`1`–`10000`). Run 2 tests `page_number=2` using `pagination_token` from Run 1 with `limit=1` (or `total_posts=1`). | `$0.005` | `$0.010` | `$0.015` (`$0.015`) | `$0.500` |
| 10 | `apimaestro/linkedin-batch-profile-posts-scraper` | `$0.005` | `{"usernames": ["satyanadella", "https://www.linkedin.com/in/williamhgates/"], "limit": 1}` | `{"usernames": ["nonexistent-profile-xyz-999999"], "limit": 1}` | `limit` (`1`–`100`/profile) vs `total_posts` (`1`–`10000`/profile). Run 2 tests `total_posts=2` override on `['satyanadella']`. | `$0.005` | `$0.010` | `$0.020` (`$0.020`) | `$1.000` |
| 11 | `apimaestro/linkedin-posts-search-scraper-no-cookies` | `$0.005` | `{"keyword": "\"AI\"", "sort_type": "date_posted", "date_filter": "past-week", "page_number": 1, "limit": 2}` | `{"keyword": "zzzzzzunlikelytoken999999", "page_number": 1, "limit": 1}` | Manual `page_number` (`limit` `1`–`50`) or auto `total_posts` (`1`–`10000`). Run 2 tests URN filter `company_urns='1441,1035'`, `page_number=2`, `limit=1`. | `$0.005` | `$0.010` | `$0.015` (`$0.015`) | `$0.250` |
| 12 | `apimaestro/linkedin-company-posts` | `$0.005` | `{"company_name": "google", "page_number": 1, "sort": "recent", "limit": 2}` | `{"company_name": "this-company-does-not-exist-999999", "page_number": 1, "limit": 1}` | Manual `page_number` (`>=1`), `limit` (`1`–`100`), no `total_posts`. Run 2 tests URL input + `page_number=2`, `sort='top'`, `limit=1`. | `$0.005` | `$0.010` | `$0.015` (`$0.015`) | `$0.500` |
| 13 | `apimaestro/linkedin-post-detail` | `$0.005` | `{"post_urls": ["https://www.linkedin.com/posts/satyanadella_no-one-becomes-a-clinician-to-do-paperwork-activity-7302346926123798528-jitu", "7302346926123798528"]}` | `{"post_urls": ["9999999999999999999"]}` | No pagination; batch `maxItems=1000`. Run 1 tests deduplication/mixed URL+ID handling. | `$0.005` | `$0.010` | `$0.010` (`$0.015`) | `$0.010` |
| 14 | `apimaestro/linkedin-jobs-scraper-api` | `$0.005` | `{"keywords": "software engineer", "location": "United States", "remote": "remote", "page_number": 1, "limit": 2}` | `{"keywords": "zzzzzznonexistentrole999999", "location": "Worldwide", "page_number": 1, "limit": 1}` | Manual `page_number` (`>=1`), `limit` (`1`–`100`). Run 2 tests `keywords=''`, `company_id='1035'`, `page_number=2`, `limit=1`. | `$0.005` | `$0.010` | `$0.015` (`$0.015`) | `$0.500` |
| 15 | `apimaestro/linkedin-job-detail` | `$0.005` | `{"job_id": ["4011051212", "4218816602"]}` | `{"job_id": ["999999999999"]}` | No pagination; batch `maxItems=100`. Prefer passing 2 live `job_id` values discovered from Actor 14 Run 1. | `$0.005` | `$0.010` | `$0.010` (`$0.015`) | `$0.005` |
| 16 | `apimaestro/linkedin-profile-reactions` | `$0.005` | `{"usernames": ["satyanadella", "williamhgates"], "limit": 1}` | `{"usernames": ["nonexistent-profile-xyz-999999"], "limit": 1}` | Auto-pagination up to `limit` (`1`–`3000` per profile); verifies README contradiction (`100` vs `3000`). | `$0.005` | `$0.010` | `$0.010` (`$0.015`) | `$1.000` |
| 17 | `apimaestro/linkedin-post-reactions` | `$0.005` | `{"post_urls": ["7302346926123798528"], "page_number": 1, "reaction_type": "ALL", "limit": 2}` | `{"post_urls": ["9999999999999999999"], "page_number": 1, "limit": 1}` | `page_number` (`>=1`, shared across batch), `limit` (`1`–`100`). Run 2 tests `page_number=2`, `reaction_type='LIKE'`, `limit=1`. | `$0.005` | `$0.010` | `$0.015` (`$0.015`) | `$1.000` |
| 18 | `apimaestro/linkedin-profile-comments` | `$0.005` | `{"usernames": ["satyanadella", "williamhgates"], "limit": 1}` | `{"usernames": ["nonexistent-profile-xyz-999999"], "limit": 1}` | Auto-pagination up to `limit` (`1`–`3000` comments/profile). | `$0.005` | `$0.010` | `$0.010` (`$0.015`) | `$1.000` |
| 19 | `apimaestro/linkedin-post-comments-replies-engagements-scraper-no-cookies` | `$0.005` | `{"postIds": ["7289521182721093633"], "page_number": 1, "sortOrder": "most recent", "limit": 2}` | `{"postIds": ["9999999999999999999"], "page_number": 1, "limit": 1}` | `page_number` (`>=1`), `limit` (`1`–`100`). Run 2 tests `page_number=2`, `sortOrder='most relevant'`, `limit=1` (also verifies nested replies). | `$0.005` | `$0.010` | `$0.015` (`$0.015`) | `$1.000` |
| 20 | `apimaestro/linkedin-post-reshares` | `$0.005` | `{"post_urls": ["7314489215000408064"], "page_number": 1, "limit": 2}` | `{"post_urls": ["9999999999999999999"], "page_number": 1, "limit": 1}` | `page_number` (`>=1`, shared across batch), `limit` (`1`–`100`). Run 2 tests `page_number=2`, `limit=1`. | `$0.005` | `$0.010` | `$0.015` (`$0.015`) | `$1.000` |

**Totals (19 Actors):**
- **Tier 1 (1 Run/Actor):** **`$0.105`** | **Tier 1 (2 Runs/Actor):** **`$0.210`**
- **Tier 2 (1 Run/Actor):** **`$0.210`** | **Tier 2 (2 Runs/Actor):** **`$0.285`** (higher modeled cost **`$0.325`**)
- **Combined with Actor 01 (`$0.005`):** **`$0.290`** total across all 20 Actors under Tier 2 expected.

---

## 3. Validation scope

The current plan has two attempts per Actor. Stage B includes the validation cases listed in the [Tier 2 input templates](public-research/benchmark-plan.md). Additional attempts require a separate scope decision and budget reconciliation.
