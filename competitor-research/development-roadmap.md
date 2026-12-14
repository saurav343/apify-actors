# 20-Actor Portfolio Development Roadmap

**Governing Standard:** [`../ENGINEERING_STANDARDS.md`](../ENGINEERING_STANDARDS.md)
**Mandatory Priority Order:** `Data acquisition -> Real extraction -> Accuracy -> Feature parity -> Performance -> Deployment`

---

## 1. Critical Path Gate (Phase 0 — Before Building Scrapers)

Per [`../actor-01/evidence/data-source-feasibility.md`](../actor-01/evidence/data-source-feasibility.md) and `ENGINEERING_STANDARDS.md` Section 5, **all 20 Actors are currently `BLOCKED` on live arbitrary LinkedIn extraction** under the simultaneous constraints of:
1. No Bright Data / no paid third-party data APIs
2. No API Maestro backend wrapping
3. No customer LinkedIn passwords or cookies
4. No bypassing authentication, anti-bot protections, or CAPTCHAs

**Phase 0 Deliverables (Required Gate):**
1. **Policy / Source Decision:** Approve one permitted acquisition path (e.g., licensed commercial data provider with Apify Store redistribution rights, official LinkedIn Partner API, or explicit authorized/BYOK customer-key architecture). *Note: Public unauthenticated pages can only partially serve `linkedin-job-detail` (`15`), `linkedin-jobs-scraper-api` (`14`), and limited `linkedin-post-detail` (`13`) previews — they fail rate-limits and field parity for profile/search/reactions/comments.*
2. **Controlled Competitor Benchmark Execution (`<= $0.33` expected under `$1.00` budget):** Execute [`benchmark-plan.md`](./benchmark-plan.md) Tier 2 runs across Actors `02`–`20` (`maxTotalChargeUsd=0.05` cap per run) to convert `UNVERIFIED` README guesses into verified reference `output.json` contracts.

---

## 2. Shared Core Architecture Extraction (Before Wave 1)

Extract reusable modules from [`../actor01-profile/`](../actor01-profile/) into a shared internal package (`linkedin_core/` or mirrored template modules) so all 20 Actors share:
- **`validators/`**: LinkedIn profile/company/post/job URL, slug, numeric ID, and URN parsers + comma-separated list normalization.
- **`sources/`**: Pluggable `DataSourceProvider` protocol, HTTP client with bounded timeouts, retry/backoff, and fail-closed `SOURCE_UNAVAILABLE` handling.
- **`models/` & `normalizers/`**: Pydantic v2 strict models, missing-value preservation (`null` vs `false`/`0` per Section 4), and nested timestamp/location/stats types.
- **`core/`**: Batch queue runner, token/page pagination engine, Apify Dataset & Key-Value Store adapters, PII redaction logger, and `PAY_PER_EVENT` billing hooks.

---

## 3. Phased Delivery Schedule (Aligned to Sheet Priorities & Deadlines)

| Wave | Sheet Priority | Sheet Target Date | Actors Covered | Focus & Dependencies |
|---|---|---|---|---|
| **Phase 0** | Blocker Gate | Immediate | All 20 (`01`–`20`) | Resolve Section 5 live data acquisition path; run `$0.285`–`$0.325` Tier 2 competitor benchmark across `02`–`20`; extract shared core from `actor01-profile/`. |
| **Wave 1 (P1)** | `P1.1`–`P1.4` | `2026-12-10` | **01** Profile Detail (`PARTIAL` MVP), **02** Company Detail, **03** Profile Search, **04** Companies Search | Core entity lookup & discovery foundation. Note: `02` (`2.96★`) is a high-value quality win; `03` email guessing must be restricted to consented/verified sources only. |
| **Wave 2 (P2)** | `P2.1`–`P2.4` | `2026-12-11` | **05** Profile Batch, **06** Profile Full Sections, **07** Company Employees, **08** Company Posts Batch | Reuses Wave 1 entity extractors inside shared async batch runner (`max 1000` / `500` items). Note: `07` (`2.92★`, 81 timeouts) is a key reliability opportunity; `06` (`$0.01/item`) adds locale & 8 full sections. |
| **Wave 3A (P3 Posts)** | `P3.1`–`P3.5` | `2026-12-13` | **09** Profile Posts, **10** Batch Profile Posts, **11** Posts Search, **12** Company Posts, **13** Post Detail | Unified post parser & media/article/document/reshare normalizer + cursor (`pagination_token`) & `total_posts` pagination engine. |
| **Wave 3B (P3 Jobs)** | `P3.6`–`P3.7` | `2026-12-13` | **14** Jobs Search (`3.73★`), **15** Job Detail | Independent jobs domain (lowest auth dependency among all 20 if public job views are permitted; validate rate-limits, salary, and apply counts). |
| **Wave 4 (P4 Engagement)** | `P4.1`–`P4.5` | `2026-12-14` | **16** Profile Reactions, **17** Post Reactions, **18** Profile Comments, **19** Post Comments & Replies, **20** Post Reshares | Shares Wave 3A post/actor models plus engagement-specific schemas (nested `parent_comment_id`, `reaction_type` filters). |

---

## 4. Definition of Done Per Actor (`ENGINEERING_STANDARDS.md` Section 10)

Each Actor (`actor-01/` through `actor-20/`) can transition to `VERIFIED` **only** when its own `actor-XX/evidence/` directory contains all 11 mandatory reports (`capability-matrix.json`, `field-comparison.json`, `field-mapping.json`, `live-test-results.json`, `feature-gap-analysis.md`, `acceptance-tests.md`, `accuracy-report.md`, `performance-report.md`, `cost-report.md`, `data-source-feasibility.md`, `production-readiness.md`) plus competitor & our-actor redacted `input.json`/`output.json`/`run-log.txt`, and passes:
1. Permitted live data acquisition & commercial redistribution clearance.
2. Live field accuracy & parity comparison against the competitor benchmark output.
3. Unit, integration, negative-input, Docker local build, and Apify Cloud live runs.
4. Security checks (no leaked credentials, fail-closed auth checks, PII redaction) and unit-economics verification.
