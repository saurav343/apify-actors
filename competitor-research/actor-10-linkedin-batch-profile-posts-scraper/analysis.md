# Actor 10 — Competitor Analysis: `Mass Profile Posts Scraper for LinkedIn | No Cookies` (`apimaestro/linkedin-batch-profile-posts-scraper`)

**Google Sheet Mapping:** S.No. `10` | Priority `P3.2` | Deadline `2026-12-13` | Category: **Profile Posts (Batch)**
**Current Portfolio Status (`ENGINEERING_STANDARDS.md`):** `PLANNED` (Live data acquisition assessment: `BLOCKED` under Section 5 — batch LinkedIn profile activity extraction lacks a permitted unauthenticated source.)

---

## 1. Identity, Build & Runtime Configuration

| Attribute | Observed Value |
|---|---|
| **Apify Actor ID** | `r4oNX7IHlW4RQAjKP` |
| **Store URL** | https://apify.com/apimaestro/linkedin-batch-profile-posts-scraper |
| **Latest Build** | `0.1.59` (finished `2026-12-02T23:24:56.779Z`) |
| **Created / Last Modified** | `2025-03-15T13:28:58.535Z` / `2026-12-02T23:25:03.954Z` |
| **Template / Memory Range** | `python-start` / `128`–`1024` MB |
| **Default Run Options** | Memory `256` MB, Timeout `3600` s, `restartOnError=False` |
| **Categories** | `SOCIAL_MEDIA, AUTOMATION, DEVELOPER_TOOLS` |
| **Source Code Hidden** | `True` |

---

## 2. Adoption, Reliability & Public Reviews

| Metric | Value |
|---|---|
| **Total Users** | `3,633` (7d: `86`, 30d: `166`, 90d: `293`) |
| **Total All-Time Runs** | `1,076,610` (Bookmarks: `129`) |
| **30-Day Runs Breakdown** | Total `99,210` — Succeeded `99,182` (**99.97%**), Failed `24`, Aborted `0`, Timed-Out `4` |
| **Review Score & Count** | **`4.98★`** across `13` reviews (5★=10, 4★=0, 3★=1, 2★=1, 1★=1) |

---

## 3. Input Schema Specification (`input-schema.json`)

**Required Fields:** `['usernames']`

| Field | Type | Required | Default / Prefill | Constraints | Description |
|---|---|---|---|---|---|
| `usernames` | `array` | Yes | prefill: `["satyanadella", "https://www.linkedin.com/in/williamhgates/"]` | `minItems=1`, `maxItems=1000`, `uniqueItems=True` | List of LinkedIn profile identifiers. You can use either: - Usernames (e.g., 'satyanadella') - Profile URLs (e.g., 'https://www.linkedin.com/in/satyanadella') - Comma-separated values will be split automatically |
| `limit` | `integer` | No | `100` | `minimum=1`, `maximum=100` | Optional: Limit the number of posts returned per profile (1-100) |
| `total_posts` | `integer` | No | — | `minimum=1`, `maximum=10000` | Enable automatic pagination: Set the total number of posts to scrape per profile. This will automatically paginate through multiple pages to collect the desired number of posts, overriding the Result limit setting above. |

**Batch & Pagination Behavior:** Batch array `usernames` (`1`–`1000` items, `uniqueItems: true`). `limit` (`1`–`100` per profile, default `100`) and `total_posts` (`1`–`10000` per profile, overrides `limit` for auto-pagination).

---

## 4. Output Schema & Documented Fields

- **Formal Schema Availability:** Partial Output Preview JSON in `README.md`; no formal `outputSchema` in `actorDefinition`.
- **Documented / Previewed Output Shape:** `{posts: [{posted_at, text, url, author.{first_name, last_name, headline, profile_url, profile_picture}, stats.{total_reactions, likes, appreciations, empathy, interests, praises, comments, reposts}, media.{type, url, thumbnail}}], metadata: {pagination_token}}`.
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

- **Schema drift vs Actor 09:** README preview uses string `posted_at` (`"2 months ago"`) and plural reaction keys (`likes`, `appreciations`, `empathy`, `interests`, `praises`), whereas Actor 09 shows object `posted_at` and singular keys (`like`, `support`, `love`, `insight`, `celebrate`).
- Large default risk: `total_posts` up to `10,000` × `1,000` profiles.

---

## 7. Next Steps for Parity Implementation

1. Approve a minimal controlled competitor benchmark run (`<= 1–2` items, `maxTotalChargeUsd <= $0.05`) to capture verified competitor `output.json` and recursively map all actual field types.
2. Resolve `ENGINEERING_STANDARDS.md` Section 5 permitted data-acquisition pathway for **Profile Posts (Batch)**.
3. Implement shared Pydantic input/output models, validators, and fail-closed error handling aligned with `actor01-profile/` architecture before live cloud benchmarking.
