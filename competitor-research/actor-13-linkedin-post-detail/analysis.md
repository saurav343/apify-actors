# Actor 13 — Competitor Analysis: `Post Data Scraper for LinkedIn | No Cookies` (`apimaestro/linkedin-post-detail`)

**Google Sheet Mapping:** S.No. `13` | Priority `P3.5` | Deadline `2026-12-13` | Category: **Post Detail**
**Current Portfolio Status (`ENGINEERING_STANDARDS.md`):** `PLANNED` (Live data acquisition assessment: `PARTIAL` / `BLOCKED` — Single public LinkedIn post URLs sometimes expose basic JSON-LD/OpenGraph metadata publicly, but reliable bulk extraction with full per-reaction breakdowns (`appreciation`/`empathy`/`interest`/`praise`) and numeric-ID lookup hits LinkedIn rate-limits/authwalls without permitted APIs.)

---

## 1. Identity, Build & Runtime Configuration

| Attribute | Observed Value |
|---|---|
| **Apify Actor ID** | `d0DhjXPjkkwm4W5xK` |
| **Store URL** | https://apify.com/apimaestro/linkedin-post-detail |
| **Latest Build** | `0.1.19` (finished `2026-12-02T23:31:59.028Z`) |
| **Created / Last Modified** | `2025-04-08T17:26:29.740Z` / `2026-12-02T23:32:04.545Z` |
| **Template / Memory Range** | `python-start` / `128`–`1024` MB |
| **Default Run Options** | Memory `256` MB, Timeout `3600` s, `restartOnError=False` |
| **Categories** | `AI, LEAD_GENERATION, SOCIAL_MEDIA` |
| **Source Code Hidden** | `True` |

---

## 2. Adoption, Reliability & Public Reviews

| Metric | Value |
|---|---|
| **Total Users** | `2,378` (7d: `236`, 30d: `479`, 90d: `1,040`) |
| **Total All-Time Runs** | `509,006` (Bookmarks: `36`) |
| **30-Day Runs Breakdown** | Total `99,288` — Succeeded `99,253` (**99.96%**), Failed `22`, Aborted `0`, Timed-Out `13` |
| **Review Score & Count** | **`5★`** across `3` reviews (5★=3, 4★=0, 3★=0, 2★=0, 1★=0) |

---

## 3. Input Schema Specification (`input-schema.json`)

**Required Fields:** `['post_urls']`

| Field | Type | Required | Default / Prefill | Constraints | Description |
|---|---|---|---|---|---|
| `post_urls` | `array` | Yes | prefill: `["https://www.linkedin.com/posts/satyanadella_no-one-becomes-a-clinician-to-do-paperwork-activity-7302346926123798528-jitu", "7302346926123798528"]` | `minItems=1`, `maxItems=1000`, `uniqueItems=True` | List of LinkedIn post identifiers. You can use either: - Full post URLs (e.g., 'https://www.linkedin.com/posts/satyanadella_activity-7302346926123798528') - Post IDs (e.g., '7302346926123798528') - Comma-separated values will be split automatically |

**Batch & Pagination Behavior:** Batch array `post_urls` (`1`–`1000` post URLs or numeric activity IDs, `uniqueItems: true`). No pagination.

---

## 4. Output Schema & Documented Fields

- **Formal Schema Availability:** Output Preview JSON in `README.md`; no formal `outputSchema` in `actorDefinition`.
- **Documented / Previewed Output Shape:** `{post: {id, url, created_at.{timestamp, date, relative}, text, type}, author: {name, headline, profile_url, profile_picture}, media: [{type, duration, thumbnail}], stats: {total_reactions, reactions: {like, appreciation, empathy, interest, praise, entertainment}, comments, shares}}`.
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

- Notice README preview uses `stats.shares` and nested `stats.reactions.{like, appreciation, empathy, interest, praise, entertainment}` (different naming from Actors 09 & 10).
- Highest 30-day failed rate in small-failure group (`22` FAILED + `13` TIMED-OUT out of `99,288` runs = `99.96%` succeeded).

---

## 7. Next Steps for Parity Implementation

1. Approve a minimal controlled competitor benchmark run (`<= 1–2` items, `maxTotalChargeUsd <= $0.05`) to capture verified competitor `output.json` and recursively map all actual field types.
2. Resolve `ENGINEERING_STANDARDS.md` Section 5 permitted data-acquisition pathway for **Post Detail**.
3. Implement shared Pydantic input/output models, validators, and fail-closed error handling aligned with `actor01-profile/` architecture before live cloud benchmarking.
