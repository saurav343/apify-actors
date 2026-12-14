# Actor 16 — Competitor Analysis: `Profile Reactions Scraper for LinkedIn [No Cookies]` (`apimaestro/linkedin-profile-reactions`)

**Google Sheet Mapping:** S.No. `16` | Priority `P4.1` | Deadline `2026-12-14` | Category: **Profile Reactions**
**Current Portfolio Status (`ENGINEERING_STANDARDS.md`):** `PLANNED` (Live data acquisition assessment: `BLOCKED` under Section 5 — LinkedIn profile reaction feeds (`/recent-activity/reactions/`) are strictly gated behind member authentication.)

---

## 1. Identity, Build & Runtime Configuration

| Attribute | Observed Value |
|---|---|
| **Apify Actor ID** | `FNhKFjeL8hWQtMeZI` |
| **Store URL** | https://apify.com/apimaestro/linkedin-profile-reactions |
| **Latest Build** | `0.1.36` (finished `2026-12-02T23:42:12.822Z`) |
| **Created / Last Modified** | `2025-02-05T21:07:40.776Z` / `2026-12-02T23:42:20.250Z` |
| **Template / Memory Range** | `python-start` / `128`–`1024` MB |
| **Default Run Options** | Memory `256` MB, Timeout `3600` s, `restartOnError=False` |
| **Categories** | `SOCIAL_MEDIA, DEVELOPER_TOOLS` |
| **Source Code Hidden** | `True` |

---

## 2. Adoption, Reliability & Public Reviews

| Metric | Value |
|---|---|
| **Total Users** | `1,179` (7d: `44`, 30d: `76`, 90d: `172`) |
| **Total All-Time Runs** | `3,410,985` (Bookmarks: `40`) |
| **30-Day Runs Breakdown** | Total `343,511` — Succeeded `343,479` (**99.99%**), Failed `29`, Aborted `0`, Timed-Out `3` |
| **Review Score & Count** | **`5.0★`** across `6` reviews (5★=6, 4★=0, 3★=0, 2★=0, 1★=0) |

---

## 3. Input Schema Specification (`input-schema.json`)

**Required Fields:** `[]`

| Field | Type | Required | Default / Prefill | Constraints | Description |
|---|---|---|---|---|---|
| `usernames` | `array` | No | prefill: `["satyanadella", "https://www.linkedin.com/in/williamhgates/"]` | `minItems=1`, `maxItems=1000`, `uniqueItems=True` | List of LinkedIn profile identifiers. You can use either: - Usernames (e.g., 'satyanadella') - Profile URLs (e.g., 'https://www.linkedin.com/in/satyanadella') - Comma-separated values will be split automatically |
| `limit` | `integer` | No | `100` | `minimum=1`, `maximum=3000` | Maximum number of reactions to extract per profile (1-3000). Default is 100 reactions per profile |

**Batch & Pagination Behavior:** Batch array `usernames` (`1`–`1000` items, `uniqueItems: true`); auto-paginates up to `limit` (`1`–`3000` reactions per profile, default `100`).

---

## 4. Output Schema & Documented Fields

- **Formal Schema Availability:** Partial Output Preview JSON in `README.md` (with syntax glitches); no formal `outputSchema` in `actorDefinition`.
- **Documented / Previewed Output Shape:** `reactions: [{action, text, author: {firstName, lastName, headline, profile_url, profile_picture}, post_stats: {totalReactionCount, like, appreciation, empathy, interest, praise, comments, reposts}, timestamps: {relative}}], metadata: {pagination_token}`.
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

- **README contradiction:** Line 23 says `'up to 3000 reactions'`, while line 27 says `'Maximum: 100 reactions per profile'` (schema `maximum` is `3000`).
- `required` is `[]` in `input-schema.json` even though `usernames` has no `default` (only `prefill`).
- README JSON preview has formatting errors (stray `},`, `"profile_url": "...":,`, unclosed `[`). Notice `author` uses camelCase `firstName`/`lastName` and `post_stats` uses `totalReactionCount`.

---

## 7. Next Steps for Parity Implementation

1. Approve a minimal controlled competitor benchmark run (`<= 1–2` items, `maxTotalChargeUsd <= $0.05`) to capture verified competitor `output.json` and recursively map all actual field types.
2. Resolve `ENGINEERING_STANDARDS.md` Section 5 permitted data-acquisition pathway for **Profile Reactions**.
3. Implement shared Pydantic input/output models, validators, and fail-closed error handling aligned with `actor01-profile/` architecture before live cloud benchmarking.
