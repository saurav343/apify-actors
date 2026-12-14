# Actor 17 — Competitor Analysis: `Post Reactions Scraper for LinkedIn` (`apimaestro/linkedin-post-reactions`)

**Google Sheet Mapping:** S.No. `17` | Priority `P4.2` | Deadline `2026-12-14` | Category: **Post Reactions**
**Current Portfolio Status (`ENGINEERING_STANDARDS.md`):** `PLANNED` (Live data acquisition assessment: `BLOCKED` under Section 5 — LinkedIn post reactor lists (individual reactor URNs, headlines, reaction types) require authentication.)

---

## 1. Identity, Build & Runtime Configuration

| Attribute | Observed Value |
|---|---|
| **Apify Actor ID** | `J9UfswnR3Kae4O6vm` |
| **Store URL** | https://apify.com/apimaestro/linkedin-post-reactions |
| **Latest Build** | `0.1.28` (finished `2026-12-02T23:32:57.629Z`) |
| **Created / Last Modified** | `2025-03-30T18:10:59.599Z` / `2026-12-02T23:33:03.157Z` |
| **Template / Memory Range** | `python-start` / `128`–`1024` MB |
| **Default Run Options** | Memory `256` MB, Timeout `3600` s, `restartOnError=False` |
| **Categories** | `AUTOMATION, SOCIAL_MEDIA, LEAD_GENERATION` |
| **Source Code Hidden** | `True` |

---

## 2. Adoption, Reliability & Public Reviews

| Metric | Value |
|---|---|
| **Total Users** | `2,313` (7d: `73`, 30d: `141`, 90d: `351`) |
| **Total All-Time Runs** | `523,891` (Bookmarks: `84`) |
| **30-Day Runs Breakdown** | Total `29,462` — Succeeded `29,459` (**99.99%**), Failed `3`, Aborted `0`, Timed-Out `0` |
| **Review Score & Count** | **`5.0★`** across `4` reviews (5★=4, 4★=0, 3★=0, 2★=0, 1★=0) |

---

## 3. Input Schema Specification (`input-schema.json`)

**Required Fields:** `[]`

| Field | Type | Required | Default / Prefill | Constraints | Description |
|---|---|---|---|---|---|
| `post_urls` | `array` | No | prefill: `["https://www.linkedin.com/posts/satyanadella_no-one-becomes-a-clinician-to-do-paperwork-activity-7302346926123798528-jitu", "7302346926123798528"]` | `minItems=1`, `maxItems=1000`, `uniqueItems=True` | List of LinkedIn post identifiers. You can use either: - Full post URLs (e.g., 'https://www.linkedin.com/posts/satyanadella_activity-7302346926123798528') - Post IDs (e.g., '7302346926123798528') - Comma-separated values will be split automatically |
| `page_number` | `integer` | No | `1` | `minimum=1` | Page number for pagination (starts from 1). Same page number applies to all posts in batch mode. |
| `reaction_type` | `string` | No | `"ALL"` | `enum=['ALL', 'LIKE', 'PRAISE', 'EMPATHY', 'APPRECIATION', 'INTEREST']` | Filter reactions by type (ALL returns all reaction types) |
| `limit` | `integer` | No | `100` | `minimum=1`, `maximum=100` | Limit the number of reactions per post (1-100) |

**Batch & Pagination Behavior:** Batch array `post_urls` (`1`–`1000` items, `uniqueItems: true`); `page_number` (`>=1`, applies identically to all posts in batch mode); `reaction_type` (`ALL`, `LIKE`, `PRAISE`, `EMPATHY`, `APPRECIATION`, `INTEREST`); `limit` `1`–`100` (default `100`).

---

## 4. Output Schema & Documented Fields

- **Formal Schema Availability:** Output Preview JSON in `README.md`; no formal `outputSchema` in `actorDefinition`.
- **Documented / Previewed Output Shape:** `{reaction_type, reactor: {urn, name, headline, profile_url, profile_pictures: {small, medium, large, original}}, _metadata: {post_url, page_number, reaction_type}}`.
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

- **README vs Schema mismatch:** README lists singular `post_url` (required) and `limit` default `50`, while `input-schema.json` uses array `post_urls` (`required: []`, only `prefill`) and `limit` default `100`.
- In batch mode, `page_number` is applied globally across all posts rather than per-post.
- `reaction_type` enum omits `SUPPORT`/`ENTERTAINMENT`.

---

## 7. Next Steps for Parity Implementation

1. Approve a minimal controlled competitor benchmark run (`<= 1–2` items, `maxTotalChargeUsd <= $0.05`) to capture verified competitor `output.json` and recursively map all actual field types.
2. Resolve `ENGINEERING_STANDARDS.md` Section 5 permitted data-acquisition pathway for **Post Reactions**.
3. Implement shared Pydantic input/output models, validators, and fail-closed error handling aligned with `actor01-profile/` architecture before live cloud benchmarking.
