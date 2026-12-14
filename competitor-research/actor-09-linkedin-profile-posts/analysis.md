# Actor 09 — Competitor Analysis: `Profile Posts Scraper for LinkedIn [No Cookies]` (`apimaestro/linkedin-profile-posts`)

**Google Sheet Mapping:** S.No. `9` | Priority `P3.1` | Deadline `2026-12-13` | Category: **Profile Posts**
**Current Portfolio Status (`ENGINEERING_STANDARDS.md`):** `PLANNED` (Live data acquisition assessment: `BLOCKED` under Section 5 — LinkedIn profile activity/posts pagination and reaction-type counts require authenticated or anti-bot-bypassed APIs.)

---

## 1. Identity, Build & Runtime Configuration

| Attribute | Observed Value |
|---|---|
| **Apify Actor ID** | `LQQIXN9Othf8f7R5n` |
| **Store URL** | https://apify.com/apimaestro/linkedin-profile-posts |
| **Latest Build** | `0.1.65` (finished `2026-12-02T23:41:16.237Z`) |
| **Created / Last Modified** | `2024-12-24T23:18:17.956Z` / `2026-12-02T23:41:22.666Z` |
| **Template / Memory Range** | `python-start` / `128`–`1024` MB |
| **Default Run Options** | Memory `128` MB, Timeout `3600` s, `restartOnError=False` |
| **Categories** | `SOCIAL_MEDIA, LEAD_GENERATION, AUTOMATION` |
| **Source Code Hidden** | `True` |

---

## 2. Adoption, Reliability & Public Reviews

| Metric | Value |
|---|---|
| **Total Users** | `24,506` (7d: `836`, 30d: `1,731`, 90d: `3,373`) |
| **Total All-Time Runs** | `17,940,837` (Bookmarks: `668`) |
| **30-Day Runs Breakdown** | Total `1,122,947` — Succeeded `1,122,644` (**99.97%**), Failed `51`, Aborted `95`, Timed-Out `157` |
| **Review Score & Count** | **`4.84★`** across `65` reviews (5★=51, 4★=6, 3★=3, 2★=1, 1★=4) |

---

## 3. Input Schema Specification (`input-schema.json`)

**Required Fields:** `['username']`

| Field | Type | Required | Default / Prefill | Constraints | Description |
|---|---|---|---|---|---|
| `username` | `string` | Yes | `"satyanadella"` | — | LinkedIn profile username (e.g., 'satyanadella' or  'linkedin.com/in/satyanadella') |
| `page_number` | `integer` | No | `1` | `minimum=1` | Page number for pagination (first page returns a pagination token for subsequent pages) |
| `pagination_token` | `string` | No | — | — | Token from previous page response for paginated requests (optional, only needed for pages after first). For example, to get result from page 2, use pagination token from response of page 1 |
| `limit` | `integer` | No | `100` | `minimum=1`, `maximum=100` | Optional: Limit the number of results per page (1-100) |
| `total_posts` | `integer` | No | — | `minimum=1`, `maximum=10000` | Enable automatic pagination: Set the total number of posts to scrape. This will override manual pagination settings. |

**Batch & Pagination Behavior:** Single `username`. Supports manual pagination (`page_number` + `pagination_token` from prior output, `limit` `1`–`100`) AND automatic pagination (`total_posts` `1`–`10000`, which overrides manual settings).

---

## 4. Output Schema & Documented Fields

- **Formal Schema Availability:** Detailed Output Structure JSON in `README.md` (5 sample post types + pagination token); no formal `outputSchema` in `actorDefinition`.
- **Documented / Previewed Output Shape:** `{success, message, data: {posts: [{urn, full_urn, posted_at.{date, relative, timestamp}, text, url, post_type, author.{first_name, last_name, headline, username, profile_url, profile_picture}, stats.{total_reactions, like, support, love, insight, celebrate, comments, reposts}, media/article/document/reshared_post}], pagination_token}}`.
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

- Manual pagination requires passing `pagination_token` from the prior run's response when `total_posts` is not set.
- README output preview shows nested wrapper `{success, data: {posts: [...], pagination_token}}`, whereas billing is per `apify-default-dataset-item` (`$0.005/item`).
- Second highest adoption (`24,506` users, `17.94M` runs, `4.84★` across 65 reviews).

---

## 7. Next Steps for Parity Implementation

1. Approve a minimal controlled competitor benchmark run (`<= 1–2` items, `maxTotalChargeUsd <= $0.05`) to capture verified competitor `output.json` and recursively map all actual field types.
2. Resolve `ENGINEERING_STANDARDS.md` Section 5 permitted data-acquisition pathway for **Profile Posts**.
3. Implement shared Pydantic input/output models, validators, and fail-closed error handling aligned with `actor01-profile/` architecture before live cloud benchmarking.
