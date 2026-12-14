# Actor 19 — Competitor Analysis: `Post Comments & Engagements Scraper for LinkedIn | No Cookies` (`apimaestro/linkedin-post-comments-replies-engagements-scraper-no-cookies`)

**Google Sheet Mapping:** S.No. `19` | Priority `P4.4` | Deadline `2026-12-14` | Category: **Post Comments & Replies**
**Current Portfolio Status (`ENGINEERING_STANDARDS.md`):** `PLANNED` (Live data acquisition assessment: `BLOCKED` under Section 5 — full LinkedIn post comment pagination, nested replies, and per-reaction breakdown require authentication or anti-bot bypass.)

---

## 1. Identity, Build & Runtime Configuration

| Attribute | Observed Value |
|---|---|
| **Apify Actor ID** | `2XnpwxfhSW1fAWElp` |
| **Store URL** | https://apify.com/apimaestro/linkedin-post-comments-replies-engagements-scraper-no-cookies |
| **Latest Build** | `0.1.53` (finished `2026-12-02T23:31:01.847Z`) |
| **Created / Last Modified** | `2025-03-17T20:37:23.886Z` / `2026-12-02T23:31:08.449Z` |
| **Template / Memory Range** | `python-start` / `128`–`1024` MB |
| **Default Run Options** | Memory `256` MB, Timeout `3600` s, `restartOnError=False` |
| **Categories** | `SOCIAL_MEDIA, LEAD_GENERATION, JOBS` |
| **Source Code Hidden** | `True` |

---

## 2. Adoption, Reliability & Public Reviews

| Metric | Value |
|---|---|
| **Total Users** | `6,995` (7d: `240`, 30d: `475`, 90d: `1,178`) |
| **Total All-Time Runs** | `1,013,864` (Bookmarks: `117`) |
| **30-Day Runs Breakdown** | Total `62,557` — Succeeded `62,519` (**99.94%**), Failed `26`, Aborted `10`, Timed-Out `2` |
| **Review Score & Count** | **`4.98★`** across `7` reviews (5★=6, 4★=0, 3★=0, 2★=0, 1★=1) |

---

## 3. Input Schema Specification (`input-schema.json`)

**Required Fields:** `['postIds']`

| Field | Type | Required | Default / Prefill | Constraints | Description |
|---|---|---|---|---|---|
| `postIds` | `array` | Yes | prefill: `["7289521182721093633", "https://www.linkedin.com/posts/satyanadella_big-day-for-microsoft-365-copilot-im-really-activity-7320867199693246465-BAA0/"]` | `minItems=1`, `maxItems=500`, `uniqueItems=True` | List of LinkedIn post identifiers. You can use any of these formats: - Numeric post IDs (e.g., '7289521182721093633') - Activity URLs (e.g., 'https://www.linkedin.com/posts/satyanadella_mayo-clinic-accelerates-personalized-medicine-activity-7285003244957773826-TrmI') - Full post URLs (e.g., 'https://www.linkedin.com/posts/ajjames_why-hasnt-the-us-created-an-lvmh-style-luxury-activity-7302346926123798528-dMnz') - Comma-separated values will be split automatically |
| `page_number` | `integer` | No | `1` | `minimum=1` | Page number for pagination (starts from 1) |
| `sortOrder` | `string` | No | `"most recent"` | `enum=['most recent', 'most relevant']` | How comments should be sorted |
| `limit` | `integer` | No | `100` | `minimum=1`, `maximum=100` | Optional: Limit the number of comments returned per post (1-100) |

**Batch & Pagination Behavior:** Batch array `postIds` (`1`–`500` items, `uniqueItems: true`); `page_number` (`>=1`, default `1`); `sortOrder` (`most recent` vs `most relevant`); `limit` `1`–`100` per post (default `100`).

---

## 4. Output Schema & Documented Fields

- **Formal Schema Availability:** Output Structure JSON in `README.md` (comments + reply fields); no formal `outputSchema` in `actorDefinition`.
- **Documented / Previewed Output Shape:** `{comment_id, text, posted_at: {timestamp, date, relative}, is_edited, is_pinned, comment_url, comment_type, parent_comment_id (on replies), author: {name, headline, profile_url, profile_picture}, stats: {total_reactions, reactions: {like, appreciation, empathy, interest, praise}, comments}, post_input}`.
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

- **Default sort mismatch:** README Sorting Options states `'Most relevant (default)'`, while `input-schema.json` sets `default: "most recent"` (and enum title calls it `'Most recent (default)'`).
- README explicitly warns `'Most recent: Shows the newest comments first (may not always work for all posts)'`.
- Mixed naming convention in `input-schema.json` (`postIds`, `sortOrder` camelCase alongside `page_number` snake_case) and `postIds` cap is `500`.

---

## 7. Next Steps for Parity Implementation

1. Approve a minimal controlled competitor benchmark run (`<= 1–2` items, `maxTotalChargeUsd <= $0.05`) to capture verified competitor `output.json` and recursively map all actual field types.
2. Resolve `ENGINEERING_STANDARDS.md` Section 5 permitted data-acquisition pathway for **Post Comments & Replies**.
3. Implement shared Pydantic input/output models, validators, and fail-closed error handling aligned with `actor01-profile/` architecture before live cloud benchmarking.
