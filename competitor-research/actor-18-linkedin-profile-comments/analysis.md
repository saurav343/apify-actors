# Actor 18 — Competitor Analysis: `Profile Comments Scraper for LinkedIn [No Cookies]` (`apimaestro/linkedin-profile-comments`)

**Google Sheet Mapping:** S.No. `18` | Priority `P4.3` | Deadline `2026-12-14` | Category: **Profile Comments**
**Current Portfolio Status (`ENGINEERING_STANDARDS.md`):** `PLANNED` (Live data acquisition assessment: `BLOCKED` under Section 5 — LinkedIn profile comment activity feeds (`/recent-activity/comments/`) are auth-gated.)

---

## 1. Identity, Build & Runtime Configuration

| Attribute | Observed Value |
|---|---|
| **Apify Actor ID** | `7TNcROe1C2CQDO3wl` |
| **Store URL** | https://apify.com/apimaestro/linkedin-profile-comments |
| **Latest Build** | `0.1.39` (finished `2026-12-02T23:37:24.743Z`) |
| **Created / Last Modified** | `2025-02-05T16:24:14.546Z` / `2026-12-02T23:37:33.418Z` |
| **Template / Memory Range** | `python-start` / `128`–`1024` MB |
| **Default Run Options** | Memory `256` MB, Timeout `3600` s, `restartOnError=False` |
| **Categories** | `LEAD_GENERATION, SOCIAL_MEDIA` |
| **Source Code Hidden** | `True` |

---

## 2. Adoption, Reliability & Public Reviews

| Metric | Value |
|---|---|
| **Total Users** | `1,991` (7d: `90`, 30d: `186`, 90d: `400`) |
| **Total All-Time Runs** | `1,288,788` (Bookmarks: `53`) |
| **30-Day Runs Breakdown** | Total `56,087` — Succeeded `56,080` (**99.99%**), Failed `5`, Aborted `0`, Timed-Out `2` |
| **Review Score & Count** | **`5★`** across `6` reviews (5★=6, 4★=0, 3★=0, 2★=0, 1★=0) |

---

## 3. Input Schema Specification (`input-schema.json`)

**Required Fields:** `[]`

| Field | Type | Required | Default / Prefill | Constraints | Description |
|---|---|---|---|---|---|
| `usernames` | `array` | No | prefill: `["satyanadella", "https://www.linkedin.com/in/williamhgates/"]` | `minItems=1`, `maxItems=100`, `uniqueItems=True` | List of LinkedIn profile identifiers. You can use either: - Usernames (e.g., 'satyanadella') - Profile URLs (e.g., 'https://www.linkedin.com/in/satyanadella') - Comma-separated values will be split automatically |
| `limit` | `integer` | No | `100` | `minimum=1`, `maximum=3000` | Maximum number of comments to extract per profile (1-3000). The actor will automatically paginate through all pages until reaching this limit. Default is 100 comments per profile |

**Batch & Pagination Behavior:** Batch array `usernames` (`1`–`100` items, `uniqueItems: true`); auto-paginates up to `limit` (`1`–`3000` comments per profile, default `100`).

---

## 4. Output Schema & Documented Fields

- **Formal Schema Availability:** Output Preview JSON in `README.md`; no formal `outputSchema` in `actorDefinition`.
- **Documented / Previewed Output Shape:** `{comments: [{posted_at, text, url, author: {first_name, last_name, headline, profile_url, profile_picture}, stats: {total_reactions, likes, appreciations, empathy, interests, praises, comments, reposts}, media: {type, url, thumbnail}}], metadata: {pagination_token}}`.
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

- Batch limit is `100` profiles (`maxItems: 100`), lower than `1000` on Profile Reactions (`16`) and Batch Profile Posts (`10`).
- `required` is `[]` in `input-schema.json` despite `usernames` having no `default`.
- README output preview closely mirrors Actor 10 (`likes`/`appreciations`/`empathy`/`interests`/`praises` plural keys; URL placeholder shows `/comments/...`).

---

## 7. Next Steps for Parity Implementation

1. Approve a minimal controlled competitor benchmark run (`<= 1–2` items, `maxTotalChargeUsd <= $0.05`) to capture verified competitor `output.json` and recursively map all actual field types.
2. Resolve `ENGINEERING_STANDARDS.md` Section 5 permitted data-acquisition pathway for **Profile Comments**.
3. Implement shared Pydantic input/output models, validators, and fail-closed error handling aligned with `actor01-profile/` architecture before live cloud benchmarking.
