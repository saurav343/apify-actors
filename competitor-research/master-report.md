# API Maestro 20-Actor Competitor Research — Master Report

**Date:** `2026-12-10`
**Scope:** Complete discovery and read-only public analysis of all 20 `apimaestro` LinkedIn Actors on Apify Store (Actor 01 already benchmarked in [`../actor-01/evidence/`](../actor-01/evidence/); Actors 02–20 documented under [`./`](./)).
**Zero Paid Runs Rule:** All data in this report was collected solely via bounded read-only HTTP GET requests (`<= 10s` timeout) to the tracking Google Sheet CSV, Apify public APIs, Apify Store pages, and GitHub API/web search.

---

## 1. Discovery & Source Reconciliation

| Source | Status | Count | Notes |
|---|---|---|---|
| **Tracking Google Sheet CSV** | `200 OK` | **20** | Saved snapshot at [`google-sheet-snapshot.csv`](./google-sheet-snapshot.csv); defines S.No. `1`–`20`, Priorities `P1.1`–`P4.5`, Deadlines `2026-12-10` to `2026-12-14`. |
| **Apify Public Store API** (`search=apimaestro&limit=100`) | `200 OK` | **20** | Exact 1:1 match with all 20 slugs in the Google Sheet. |
| **Apify Profile Page** (`https://apify.com/apimaestro`) | `200 OK` | **20** | HTML payload confirms exact same 20 `linkedin-*` Actors; no hidden 21st Actor. |
| **Publisher Profile** (`GET /v2/users/apimaestro`) | `200 OK` | 1 | Username `APIMaestro`, verified developer identity (`apifyPartnerSince: 2026-10-09`), contact `procennedv@gmail.com`. |
| **GitHub Account** (`GET /users/apimaestro`) | `200 OK` | **0 repos** | Account exists (`created_at: 2025-03-20`), **`public_repos: 0`**, **`public_gists: 0`**. |

---

## 2. Portfolio-Wide Metrics & Aggregates

- **Total Actors:** `20` (`1` previously benchmarked + `19` remaining)
- **Sum of Total Users (non-unique across Actors):** `172,943`
- **Sum of All-Time Runs:** `112,781,037` (`~112.78M` runs)
- **30-Day Runs Volume:** `5,330,919` total (`5,329,403` succeeded = **`99.9716%`**, `323` failed, `467` aborted, `726` timed out)
- **Public Reviews:** `308` total reviews, weighted average **`4.37★`**
- **Source Visibility:** **`20 / 20`** have `isSourceCodeHidden: true` and **`0 / 20`** expose `actorDefinition.output` (`outputSchema`).

---

## 3. Complete 20-Actor Catalog Overview

| # | Apify Identifier | Actor ID | Priority | Deadline | Template (Build) | Unit Price | Users | Total Runs | 30d Success | Rating (Reviews) | Source Hidden | Benchmark |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 01 | `apimaestro/linkedin-profile-detail` | `VhxlqQXRwhW8H5hNV` | P1.1 | 2026-12-10 | `python-start` (`0.1.59`) | `$0.005` | 38,620 | 51,977,117 | 99.973% | 4.1★ (62) | `True` | VERIFIED |
| 02 | `apimaestro/linkedin-company-detail` | `ipHw77V2NMJPy8sbS` | P1.2 | 2026-12-10 | `python-start` (`0.1.53`) | `$0.005` | 9,217 | 5,460,936 | 99.966% | 2.96★ (23) | `True` | PLANNED |
| 03 | `apimaestro/linkedin-profile-search-scraper` | `pIyH7237rHZBxoO7q` | P1.3 | 2026-12-10 | `python-start` (`0.0.38`) | `$0.005` | 4,352 | 856,969 | 99.944% | 4.94★ (4) | `True` | PLANNED |
| 04 | `apimaestro/linkedin-companies-search-scraper` | `QwLfX9hYQXhA84LY3` | P1.4 | 2026-12-10 | `python-start` (`0.1.14`) | `$0.005` | 2,149 | 571,800 | 99.977% | 4.98★ (6) | `True` | PLANNED |
| 05 | `apimaestro/linkedin-profile-batch-scraper-no-cookies-required` | `GOvL4O4RwFqsdIqXF` | P2.1 | 2026-12-11 | `js` (`0.1.138`) | `$0.005` | 12,525 | 10,072,539 | 99.954% | 4.38★ (15) | `True` | PLANNED |
| 06 | `apimaestro/linkedin-profile-full-sections-scraper` | `5fajYOBUfeb6fgKlB` | P2.2 | 2026-12-11 | `python-start` (`0.1.127`) | `$0.010` | 4,096 | 3,050,887 | 99.961% | 5★ (8) | `True` | PLANNED |
| 07 | `apimaestro/linkedin-company-employees-scraper-no-cookies` | `cIdqlEvw6afc1do1p` | P2.3 | 2026-12-11 | `python-start` (`0.1.57`) | `$0.010` | 16,287 | 1,608,327 | 99.886% | 2.92★ (18) | `True` | PLANNED |
| 08 | `apimaestro/linkedin-company-posts-batch-scraper-no-cookies` | `eUv8d0ndjClMLtT1B` | P2.4 | 2026-12-11 | `python-start` (`0.1.28`) | `$0.005` | 884 | 329,875 | 99.99% | 5★ (1) | `True` | PLANNED |
| 09 | `apimaestro/linkedin-profile-posts` | `LQQIXN9Othf8f7R5n` | P3.1 | 2026-12-13 | `python-start` (`0.1.65`) | `$0.005` | 24,506 | 17,940,837 | 99.973% | 4.84★ (65) | `True` | PLANNED |
| 10 | `apimaestro/linkedin-batch-profile-posts-scraper` | `r4oNX7IHlW4RQAjKP` | P3.2 | 2026-12-13 | `python-start` (`0.1.59`) | `$0.005` | 3,633 | 1,076,610 | 99.972% | 4.98★ (13) | `True` | PLANNED |
| 11 | `apimaestro/linkedin-posts-search-scraper-no-cookies` | `5QnEH5N71IK2mFLrP` | P3.3 | 2026-12-13 | `python-start` (`0.1.47`) | `$0.005` | 24,174 | 4,220,775 | 99.987% | 4.71★ (36) | `True` | PLANNED |
| 12 | `apimaestro/linkedin-company-posts` | `mrThmKLmkxJPehxCg` | P3.4 | 2026-12-13 | `python-start` (`0.1.56`) | `$0.005` | 9,594 | 5,446,106 | 99.995% | 4.33★ (18) | `True` | PLANNED |
| 13 | `apimaestro/linkedin-post-detail` | `d0DhjXPjkkwm4W5xK` | P3.5 | 2026-12-13 | `python-start` (`0.1.19`) | `$0.005` | 2,378 | 509,006 | 99.965% | 5★ (3) | `True` | PLANNED |
| 14 | `apimaestro/linkedin-jobs-scraper-api` | `KE649tixwpoRnZtJJ` | P3.6 | 2026-12-13 | `python-start` (`0.1.84`) | `$0.005` | 5,602 | 1,696,056 | 99.968% | 3.73★ (8) | `True` | PLANNED |
| 15 | `apimaestro/linkedin-job-detail` | `39xxtfNEwIEQ1hRiM` | P3.7 | 2026-12-13 | `python-start` (`0.1.48`) | `$0.005` | 1,979 | 1,448,358 | 99.972% | 5★ (4) | `True` | PLANNED |
| 16 | `apimaestro/linkedin-profile-reactions` | `FNhKFjeL8hWQtMeZI` | P4.1 | 2026-12-14 | `python-start` (`0.1.36`) | `$0.005` | 1,179 | 3,410,985 | 99.991% | 5.0★ (6) | `True` | PLANNED |
| 17 | `apimaestro/linkedin-post-reactions` | `J9UfswnR3Kae4O6vm` | P4.2 | 2026-12-14 | `python-start` (`0.1.28`) | `$0.005` | 2,313 | 523,891 | 99.99% | 5.0★ (4) | `True` | PLANNED |
| 18 | `apimaestro/linkedin-profile-comments` | `7TNcROe1C2CQDO3wl` | P4.3 | 2026-12-14 | `python-start` (`0.1.39`) | `$0.005` | 1,991 | 1,288,788 | 99.988% | 5★ (6) | `True` | PLANNED |
| 19 | `apimaestro/linkedin-post-comments-replies-engagements-scraper-no-cookies` | `2XnpwxfhSW1fAWElp` | P4.4 | 2026-12-14 | `python-start` (`0.1.53`) | `$0.005` | 6,995 | 1,013,864 | 99.939% | 4.98★ (7) | `True` | PLANNED |
| 20 | `apimaestro/linkedin-post-reshares` | `WTiV7eppiChuBc8Xq` | P4.5 | 2026-12-14 | `python-start` (`0.1.26`) | `$0.005` | 469 | 277,311 | 99.965% | 5★ (1) | `True` | PLANNED |

---

## 4. Source Code Availability & Licensing Findings

1. **100% Proprietary / Closed Source:** Every one of the 20 Actors sets `isSourceCodeHidden: true` on Apify (`version 0.1`, `sourceType: SOURCE_FILES`).
2. **Zero Open-Source Code on GitHub:** `https://github.com/apimaestro` has **0 public repositories** and **0 public gists**. No MIT, Apache-2.0, GPL, or other open-source license exists.
3. **Client Integrations Are Not Source Code:** Public GitHub repositories mentioning `apimaestro` (`sergebulaev/linkedin-skills`, `strands-apify`, `shrushtiimehta/neuro-san-annual-report-reader`, `foxck016077/awesome-apify-actors`) only call Apify's API or document Actor usage. Repositories named `nimbupaniai/apimaestro-*` are an unrelated API design product.
4. **Runtime Stack Clues (`actorDefinition.meta.templateId`):** 19 of 20 Actors report `python-start`; **only Actor 05** (`linkedin-profile-batch-scraper-no-cookies-required`) reports `js` (`0.1.138`). Note that Actor 01 logged Node v20 + Crawlee (`apifyVersion: 3.2.6`) at runtime in `actor-01/evidence/competitor/run-log.txt` despite `templateId: python-start`, confirming `templateId` reflects original scaffold metadata rather than guaranteed runtime language!

---

## 5. Pricing & Monetization Findings

- **Uniform Billing Model:** All 20 Actors migrated from `PRICE_PER_DATASET_ITEM` (Jan 2026) to **`PAY_PER_EVENT`** (`apify-default-dataset-item`), updated to uniform tiered objects (`FREE` / `BRONZE` / `SILVER` / `GOLD`) on `2026-11-02`.
- **Two Price Tiers:**
  - **18 Actors at `$0.005 / dataset item` (`$5.00 / 1,000`):** Actors `01–05`, `08–20`.
  - **2 Actors at `$0.010 / dataset item` (`$10.00 / 1,000`):** **Actor 06** (`linkedin-profile-full-sections-scraper`) and **Actor 07** (`linkedin-company-employees-scraper-no-cookies`).
- **No Start Fee / No Floor:** Zero Actors declare `apify-actor-start` events or `minimalMaxTotalChargeUsd`, making ultra-low-cost controlled benchmarks (`$0.005`–`$0.010`/item) feasible if limits are pinned low.
- **Pricing Metadata Discrepancy:** Actor 06's event description erroneously reads `"$5 per 1000 Profiles with full sections + email searches"` while charging **`$0.010` per item (`$10 / 1,000`)**.

---

## 6. Cross-Actor Documentation Gaps & Quality Signals

1. **No Formal Output Schemas (`0 / 20`):** None of the 20 Actors publish an `outputSchema` in `actorDefinition`. **Seven Actors (`03, 04, 06, 07, 08, 11, 12`) plus Actor `20` provide zero JSON output preview in `README.md`**, leaving field names completely `UNVERIFIED` without benchmark runs.
2. **Schema Drift Between Related Actors:**
   - Profile Posts (`09`) vs Batch Profile Posts (`10`): `09` documents `posted_at` as an object and singular reaction keys (`like`, `support`, `love`, `insight`, `celebrate`), while `10` documents string `posted_at` and plural keys (`likes`, `appreciations`, `empathy`, `interests`, `praises`).
   - Post Detail (`13`) nests `stats.reactions` (`like`, `appreciation`, `empathy`, `interest`, `praise`, `entertainment`) and uses `shares` instead of `reposts`.
   - Profile Reactions (`16`) uses camelCase `firstName`/`lastName`/`totalReactionCount` and contains JSON syntax errors in its README snippet.
3. **README vs `input-schema.json` Contradictions:**
   - **Actor 05:** README alternates between max batch `100`, `500`, and `1000` (schema allows `1000`); README shows a single summary object while pricing bills per profile item.
   - **Actor 06:** README example uses `/company/neal-mohan/` instead of `/in/`; `usernames` is omitted from `required`.
   - **Actor 14:** README references `location_id` (schema uses `location`), states `"Returns 50"` (schema allows `limit: 1–100`), and lists `keywords`/`location` as required (`required: []` in schema).
   - **Actor 16:** README states `"up to 3000 reactions"` and `"Maximum: 100 reactions per profile"` in consecutive sections (schema max `3000`).
   - **Actor 17 & 20:** READMEs list singular `post_url` (required) whereas schemas use `post_urls` array (`required: []`).
   - **Actor 19:** README says `Most relevant (default)` whereas schema defaults `sortOrder` to `"most recent"`.
4. **Lowest-Rated Actors (Competitor Weaknesses to Outperform):**
   - **Actor 07 (`linkedin-company-employees-scraper-no-cookies`)**: `2.92★` (18 reviews), 3-hour default timeout, 81 timeouts in 30d.
   - **Actor 02 (`linkedin-company-detail`)**: `2.96★` (23 reviews).
   - **Actor 14 (`linkedin-jobs-scraper-api`)**: `3.73★` (8 reviews).

---

## 7. Data Acquisition & Engineering Standards Posture

Per [`../ENGINEERING_STANDARDS.md`](../ENGINEERING_STANDARDS.md) Section 5 (no Bright Data, no paid third-party APIs, no API Maestro backend wrapping, no customer LinkedIn cookies/passwords, no auth/CAPTCHA bypass), live arbitrary extraction across **all 20 LinkedIn Actors** currently faces the same foundational blocker documented in [`../actor-01/evidence/data-source-feasibility.md`](../actor-01/evidence/data-source-feasibility.md). Until a permitted data acquisition strategy is approved, **zero** capabilities beyond Actor 01's competitor baseline may be claimed as `VERIFIED`.
