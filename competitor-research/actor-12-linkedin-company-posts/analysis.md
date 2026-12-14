# Actor 12 — Competitor Analysis: `Company Posts Scraper for LinkedIn – No Cookies` (`apimaestro/linkedin-company-posts`)

**Google Sheet Mapping:** S.No. `12` | Priority `P3.4` | Deadline `2026-12-13` | Category: **Company Posts**
**Current Portfolio Status (`ENGINEERING_STANDARDS.md`):** `PLANNED` (Live data acquisition assessment: `BLOCKED` under Section 5 — full LinkedIn company post feed pagination and per-reaction breakdown require auth/anti-bot handling.)

---

## 1. Identity, Build & Runtime Configuration

| Attribute | Observed Value |
|---|---|
| **Apify Actor ID** | `mrThmKLmkxJPehxCg` |
| **Store URL** | https://apify.com/apimaestro/linkedin-company-posts |
| **Latest Build** | `0.1.56` (finished `2026-12-02T23:28:00.350Z`) |
| **Created / Last Modified** | `2025-02-04T17:18:14.160Z` / `2026-12-02T23:28:06.763Z` |
| **Template / Memory Range** | `python-start` / `128`–`1024` MB |
| **Default Run Options** | Memory `256` MB, Timeout `3600` s, `restartOnError=False` |
| **Categories** | `SOCIAL_MEDIA, LEAD_GENERATION` |
| **Source Code Hidden** | `True` |

---

## 2. Adoption, Reliability & Public Reviews

| Metric | Value |
|---|---|
| **Total Users** | `9,594` (7d: `423`, 30d: `829`, 90d: `1,468`) |
| **Total All-Time Runs** | `5,446,106` (Bookmarks: `236`) |
| **30-Day Runs Breakdown** | Total `243,617` — Succeeded `243,606` (**100.00%**), Failed `1`, Aborted `5`, Timed-Out `5` |
| **Review Score & Count** | **`4.33★`** across `18` reviews (5★=15, 4★=2, 3★=0, 2★=0, 1★=1) |

---

## 3. Input Schema Specification (`input-schema.json`)

**Required Fields:** `['company_name']`

| Field | Type | Required | Default / Prefill | Constraints | Description |
|---|---|---|---|---|---|
| `company_name` | `string` | Yes | `"google"` | — | Company name or Company url (e.g., 'google' or  'linkedin.com/company/google') |
| `page_number` | `integer` | No | `1` | `minimum=1` | Page number |
| `limit` | `integer` | No | `100` | `minimum=1`, `maximum=100` | Optional: Limit the number of results (1-100) |
| `sort` | `string` | No | `"recent"` | `enum=['recent', 'top']` | How to sort the company posts |

**Batch & Pagination Behavior:** Single `company_name`; manual `page_number` (`>=1`, default `1`), `limit` `1`–`100` (default `100`), and `sort` (`recent` default, or `top`). No `total_posts` auto-pagination parameter.

---

## 4. Output Schema & Documented Fields

- **Formal Schema Availability:** `UNVERIFIED` — No JSON output preview in `README.md` and no `outputSchema` in `actorDefinition`.
- **Documented / Previewed Output Shape:** Prose describes recent posts/activity, post content, media, reaction counts by type, and post URLs.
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

- Lacks `total_posts` auto-pagination (unlike Actor 09/10/11); requires manual `page_number` loops.
- README contains a truncated sentence typo: `'Simply provide a company identifier (name or LinkedIn URL) to get their .'`

---

## 7. Next Steps for Parity Implementation

1. Approve a minimal controlled competitor benchmark run (`<= 1–2` items, `maxTotalChargeUsd <= $0.05`) to capture verified competitor `output.json` and recursively map all actual field types.
2. Resolve `ENGINEERING_STANDARDS.md` Section 5 permitted data-acquisition pathway for **Company Posts**.
3. Implement shared Pydantic input/output models, validators, and fail-closed error handling aligned with `actor01-profile/` architecture before live cloud benchmarking.
