# Actor 20 — Competitor Analysis: `Post Reshares/Reposts Scraper for LinkedIn | No Cookies` (`apimaestro/linkedin-post-reshares`)

**Google Sheet Mapping:** S.No. `20` | Priority `P4.5` | Deadline `2026-12-14` | Category: **Post Reshares / Reposts**
**Current Portfolio Status (`ENGINEERING_STANDARDS.md`):** `PLANNED` (Live data acquisition assessment: `BLOCKED` under Section 5 — LinkedIn post repost/reshare viewer lists are auth-gated.)

---

## 1. Identity, Build & Runtime Configuration

| Attribute | Observed Value |
|---|---|
| **Apify Actor ID** | `WTiV7eppiChuBc8Xq` |
| **Store URL** | https://apify.com/apimaestro/linkedin-post-reshares |
| **Latest Build** | `0.1.26` (finished `2026-12-02T23:33:55.937Z`) |
| **Created / Last Modified** | `2025-04-09T17:38:44.350Z` / `2026-12-02T23:34:04.655Z` |
| **Template / Memory Range** | `python-start` / `128`–`1024` MB |
| **Default Run Options** | Memory `256` MB, Timeout `3600` s, `restartOnError=True` |
| **Categories** | `SOCIAL_MEDIA, LEAD_GENERATION` |
| **Source Code Hidden** | `True` |

---

## 2. Adoption, Reliability & Public Reviews

| Metric | Value |
|---|---|
| **Total Users** | `469` (7d: `52`, 30d: `84`, 90d: `155`) |
| **Total All-Time Runs** | `277,311` (Bookmarks: `11`) |
| **30-Day Runs Breakdown** | Total `8,511` — Succeeded `8,508` (**99.96%**), Failed `1`, Aborted `2`, Timed-Out `0` |
| **Review Score & Count** | **`5★`** across `1` reviews (5★=1, 4★=0, 3★=0, 2★=0, 1★=0) |

---

## 3. Input Schema Specification (`input-schema.json`)

**Required Fields:** `[]`

| Field | Type | Required | Default / Prefill | Constraints | Description |
|---|---|---|---|---|---|
| `post_urls` | `array` | No | prefill: `["https://www.linkedin.com/posts/satyanadella_llama-activity-7314489215000408064-wx_u", "7314489215000408064"]` | `minItems=1`, `maxItems=1000`, `uniqueItems=True` | List of LinkedIn post identifiers. You can use either: - Full post URLs (e.g., 'https://www.linkedin.com/posts/satyanadella_activity-7314489215000408064') - Post IDs (e.g., '7314489215000408064') - Comma-separated values will be split automatically |
| `page_number` | `integer` | No | `1` | `minimum=1` | Page number for pagination (starts from 1). Same page number applies to all posts in batch mode. |
| `limit` | `integer` | No | `100` | `minimum=1`, `maximum=100` | Limit the number of reposts per post (1-100) |

**Batch & Pagination Behavior:** Batch array `post_urls` (`1`–`1000` items, `uniqueItems: true`); `page_number` (`>=1`, default `1`, shared across batch); `limit` `1`–`100` per post (default `100`).

---

## 4. Output Schema & Documented Fields

- **Formal Schema Availability:** `UNVERIFIED` — No JSON output preview in `README.md` and no `outputSchema` in `actorDefinition`.
- **Documented / Previewed Output Shape:** Prose advertises reposter details (names, headlines, profile URLs, profile pictures), original post text/author/type, media, engagement stats, and timestamps.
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

- **README vs Schema mismatch:** README lists singular `post_url` (required), while `input-schema.json` uses array `post_urls` (`required: []`, only `prefill`).
- Lowest adoption in portfolio (`469` users, `277,311` runs, `1` review); `defaultRunOptions` includes `restartOnError: true`.
- No JSON output preview provided in `README.md`.

---

## 7. Next Steps for Parity Implementation

1. Approve a minimal controlled competitor benchmark run (`<= 1–2` items, `maxTotalChargeUsd <= $0.05`) to capture verified competitor `output.json` and recursively map all actual field types.
2. Resolve `ENGINEERING_STANDARDS.md` Section 5 permitted data-acquisition pathway for **Post Reshares / Reposts**.
3. Implement shared Pydantic input/output models, validators, and fail-closed error handling aligned with `actor01-profile/` architecture before live cloud benchmarking.
