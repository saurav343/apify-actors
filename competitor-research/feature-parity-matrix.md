# Portfolio Feature Parity Matrix (All 20 API Maestro Actors)

**Status Vocabulary (`ENGINEERING_STANDARDS.md` Section 2):**
Only `VERIFIED` indicates live extraction independently verified with recorded proof. All unbenchmarked competitor outputs and unbuilt replacement Actors use `PLANNED`, `MISSING`, `PARTIAL`, `SYNTHETIC_TEST_PASSED`, or `BLOCKED` accurately.

---

## 1. Master 20-Actor Parity Matrix

| # | Competitor Actor | Priority | Documented Input Parameters | Competitor Output Schema Status | Our Implementation | Competitor Benchmark Status | Permitted Live Data Status |
|---|---|---|---|---|---|---|---|
| 01 | `apimaestro/linkedin-profile-detail` | P1.1 | `username`, `includeEmail` | Verified (`Y6hzd89MsikEKb7Ii`): 6 root keys, 28 `basic_info` keys | `actor01-profile/` (MVP offline/OAuth; `0/6` live sections) | `VERIFIED` | `BLOCKED` (live) / `PARTIAL` (MVP) |
| 02 | `apimaestro/linkedin-company-detail` | P1.2 | `identifier` | README JSON preview only (`UNVERIFIED` live) | None (`PLANNED`) | `PLANNED` | `BLOCKED` (Section 5 constraints) |
| 03 | `apimaestro/linkedin-profile-search-scraper` | P1.3 | `firstname`, `lastname`, `max_profiles`, `location`, `current_job_title`, `include_email` | `MISSING` (`UNVERIFIED` — no JSON preview) | None (`PLANNED`) | `PLANNED` | `BLOCKED` (Section 5 constraints) |
| 04 | `apimaestro/linkedin-companies-search-scraper` | P1.4 | `keyword`, `page_number`, `location_ids`, `industry_ids`, `company_sizes`, `limit` | `MISSING` (`UNVERIFIED` — no JSON preview) | None (`PLANNED`) | `PLANNED` | `BLOCKED` (Section 5 constraints) |
| 05 | `apimaestro/linkedin-profile-batch-scraper-no-cookies-required` | P2.1 | `usernames`, `includeEmail` | README JSON preview only (`UNVERIFIED` live) | None (`PLANNED`) | `PLANNED` | `BLOCKED` (Section 5 constraints) |
| 06 | `apimaestro/linkedin-profile-full-sections-scraper` | P2.2 | `usernames`, `includeEmail`, `locale` | `MISSING` (`UNVERIFIED` — no JSON preview) | None (`PLANNED`) | `PLANNED` | `BLOCKED` (Section 5 constraints) |
| 07 | `apimaestro/linkedin-company-employees-scraper-no-cookies` | P2.3 | `identifier`, `max_employees`, `job_title` | `MISSING` (`UNVERIFIED` — no JSON preview) | None (`PLANNED`) | `PLANNED` | `BLOCKED` (Section 5 constraints) |
| 08 | `apimaestro/linkedin-company-posts-batch-scraper-no-cookies` | P2.4 | `company_names`, `limit` | `MISSING` (`UNVERIFIED` — no JSON preview) | None (`PLANNED`) | `PLANNED` | `BLOCKED` (Section 5 constraints) |
| 09 | `apimaestro/linkedin-profile-posts` | P3.1 | `username`, `page_number`, `pagination_token`, `limit`, `total_posts` | README JSON preview only (`UNVERIFIED` live) | None (`PLANNED`) | `PLANNED` | `BLOCKED` (Section 5 constraints) |
| 10 | `apimaestro/linkedin-batch-profile-posts-scraper` | P3.2 | `usernames`, `limit`, `total_posts` | README JSON preview only (`UNVERIFIED` live) | None (`PLANNED`) | `PLANNED` | `BLOCKED` (Section 5 constraints) |
| 11 | `apimaestro/linkedin-posts-search-scraper-no-cookies` | P3.3 | `keyword`, `sort_type`, `page_number`, `date_filter`, `limit`, `company_urns`, `author_company_urns`, `author_industry_urns`, `author_job_title`, `member_urns`, `total_posts` | `MISSING` (`UNVERIFIED` — no JSON preview) | None (`PLANNED`) | `PLANNED` | `BLOCKED` (Section 5 constraints) |
| 12 | `apimaestro/linkedin-company-posts` | P3.4 | `company_name`, `page_number`, `limit`, `sort` | `MISSING` (`UNVERIFIED` — no JSON preview) | None (`PLANNED`) | `PLANNED` | `BLOCKED` (Section 5 constraints) |
| 13 | `apimaestro/linkedin-post-detail` | P3.5 | `post_urls` | README JSON preview only (`UNVERIFIED` live) | None (`PLANNED`) | `PLANNED` | `BLOCKED` (Section 5 constraints) |
| 14 | `apimaestro/linkedin-jobs-scraper-api` | P3.6 | `keywords`, `company_id`, `location`, `page_number`, `remote`, `sort`, `date_posted`, `experienceLevel`, `easy_apply`, `under_10_applicants`, `limit` | README JSON preview only (`UNVERIFIED` live) | None (`PLANNED`) | `PLANNED` | `BLOCKED` (Section 5 constraints) |
| 15 | `apimaestro/linkedin-job-detail` | P3.7 | `job_id` | README JSON preview only (`UNVERIFIED` live) | None (`PLANNED`) | `PLANNED` | `BLOCKED` (Section 5 constraints) |
| 16 | `apimaestro/linkedin-profile-reactions` | P4.1 | `usernames`, `limit` | README JSON preview only (`UNVERIFIED` live) | None (`PLANNED`) | `PLANNED` | `BLOCKED` (Section 5 constraints) |
| 17 | `apimaestro/linkedin-post-reactions` | P4.2 | `post_urls`, `page_number`, `reaction_type`, `limit` | README JSON preview only (`UNVERIFIED` live) | None (`PLANNED`) | `PLANNED` | `BLOCKED` (Section 5 constraints) |
| 18 | `apimaestro/linkedin-profile-comments` | P4.3 | `usernames`, `limit` | README JSON preview only (`UNVERIFIED` live) | None (`PLANNED`) | `PLANNED` | `BLOCKED` (Section 5 constraints) |
| 19 | `apimaestro/linkedin-post-comments-replies-engagements-scraper-no-cookies` | P4.4 | `postIds`, `page_number`, `sortOrder`, `limit` | README JSON preview only (`UNVERIFIED` live) | None (`PLANNED`) | `PLANNED` | `BLOCKED` (Section 5 constraints) |
| 20 | `apimaestro/linkedin-post-reshares` | P4.5 | `post_urls`, `page_number`, `limit` | `MISSING` (`UNVERIFIED` — no JSON preview) | None (`PLANNED`) | `PLANNED` | `BLOCKED` (Section 5 constraints) |

---

## 2. Capability Summary Counts (Across 20 Actors)

| Dimension | `VERIFIED` | `PARTIAL` / `SYNTHETIC_TEST_PASSED` | `PLANNED` | `MISSING` | `BLOCKED` (Live Sec 5) |
|---|---|---|---|---|---|
| **Competitor Public Metadata & Input Schema** | **20** (fetched via Apify API) | 0 | 0 | 0 | 0 |
| **Competitor Live Output JSON Captured** | **1** (Actor 01) | 0 | **19** (Actors 02–20) | 0 | 0 |
| **Competitor Formal `outputSchema` in Apify** | 0 | 0 | 0 | **20** | 0 |
| **Our Code Implemented** | 0 | **1** (`actor01-profile` MVP) | **19** | 0 | 0 |
| **Our Live Data Acquisition (Section 5)** | 0 | 0 | 0 | 0 | **20** (pending policy/source resolution) |

---

## 3. Shared Cross-Actor Parity Capabilities Required

1. **Identifier Normalization (`validators`):** All 20 Actors accept mixed identifiers (slugs, full LinkedIn URLs with/without `https://`, numeric IDs, `urn:li:*`, comma-separated arrays).
2. **Input Consistency & Validation (`pydantic`):** Fix competitor schema bugs (e.g., enforce required target fields where competitor left `required: []` on Actors `03, 06, 11, 14, 16, 17, 18, 20`; accept both `location` and `location_id` or `post_url` and `post_urls` aliases cleanly if desired for drop-in migration).
3. **Pagination Modes:** Dual support for manual `(page_number, pagination_token, limit)` and automatic `(total_posts / max_profiles / max_employees / limit)` pagination.
4. **Batch Orchestration & Error Accounting:** Concurrency limiting (`<= 10` workers), per-item retry, deduplication, and explicit `failedUsernames` / error-record reporting without silent failures.
5. **Output Schema Standardization:** Match competitor JSON keys verbatim for drop-in parity where verified, and resolve cross-actor naming drift (e.g. `stats.like` vs `stats.likes`, `reposts` vs `shares`, `posted_at` object vs string) once benchmark JSONs are captured.
