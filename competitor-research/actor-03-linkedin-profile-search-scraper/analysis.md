# Actor 03 — Competitor Analysis: `Profile Search Scraper for LinkedIn + EMAIL (No Cookies)` (`apimaestro/linkedin-profile-search-scraper`)

**Google Sheet Mapping:** S.No. `3` | Priority `P1.3` | Deadline `2026-12-10` | Category: **People Search**
**Current Portfolio Status (`ENGINEERING_STANDARDS.md`):** `PLANNED` (Live data acquisition assessment: `BLOCKED` under Section 5 — LinkedIn people search requires authentication/cookies or paid third-party people-data APIs; email guessing also conflicts with Section 5 email permission rules.)

---

## 1. Identity, Build & Runtime Configuration

| Attribute | Observed Value |
|---|---|
| **Apify Actor ID** | `pIyH7237rHZBxoO7q` |
| **Store URL** | https://apify.com/apimaestro/linkedin-profile-search-scraper |
| **Latest Build** | `0.0.38` (finished `2026-12-02T23:43:11.047Z`) |
| **Created / Last Modified** | `2025-09-04T19:17:55.104Z` / `2026-12-02T23:43:21.593Z` |
| **Template / Memory Range** | `python-start` / `128`–`1024` MB |
| **Default Run Options** | Memory `256` MB, Timeout `3600` s, `restartOnError=False` |
| **Categories** | `LEAD_GENERATION, AUTOMATION, SOCIAL_MEDIA` |
| **Source Code Hidden** | `True` |

---

## 2. Adoption, Reliability & Public Reviews

| Metric | Value |
|---|---|
| **Total Users** | `4,352` (7d: `62`, 30d: `181`, 90d: `448`) |
| **Total All-Time Runs** | `856,969` (Bookmarks: `36`) |
| **30-Day Runs Breakdown** | Total `25,004` — Succeeded `24,990` (**99.94%**), Failed `1`, Aborted `10`, Timed-Out `3` |
| **Review Score & Count** | **`4.94★`** across `4` reviews (5★=3, 4★=0, 3★=0, 2★=0, 1★=1) |

---

## 3. Input Schema Specification (`input-schema.json`)

**Required Fields:** `[]`

| Field | Type | Required | Default / Prefill | Constraints | Description |
|---|---|---|---|---|---|
| `firstname` | `string` | No | `""` | — | First name of the person to search for (e.g., 'John') |
| `lastname` | `string` | No | `""` | — | Last name of the person to search for (e.g., 'Smith') |
| `max_profiles` | `integer` | No | `100` | `minimum=1`, `maximum=5000` | Maximum number of profiles to return (default: 100). Set to a larger number (e.g., 5000) to get more results. |
| `location` | `string` | No | `""` | — | Location to filter by - city, state, country, etc. (e.g., 'New York', 'San Francisco', 'London') |
| `current_job_title` | `string` | No | `""` | — | Current job title or role to filter by (e.g., 'Software Engineer', 'Product Manager', 'CEO') |
| `include_email` | `boolean` | No | `false` | — | Whether to search email addresses for found profiles (may take longer) |

**Batch & Pagination Behavior:** Single search query per run; `max_profiles` from `1` to `5000` (default `100`). No `page_number` or `pagination_token` exposed.

---

## 4. Output Schema & Documented Fields

- **Formal Schema Availability:** `UNVERIFIED` — No JSON output preview in `README.md` and no `outputSchema` in `actorDefinition`.
- **Documented / Previewed Output Shape:** Prose mentions profile details, profile URLs, and optional email discovery (exact keys unverified without live run).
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

- `required` is `[]` in `input-schema.json`, while README states 'At least one parameter is required'.
- README describes `include_email` as 'Option to guess and validate email addresses' — email guessing raises accuracy and GDPR/consent risks under Section 5.
- Default `max_profiles: 100` costs `$0.50` per run if 100 profiles are emitted.

---

## 7. Next Steps for Parity Implementation

1. Approve a minimal controlled competitor benchmark run (`<= 1–2` items, `maxTotalChargeUsd <= $0.05`) to capture verified competitor `output.json` and recursively map all actual field types.
2. Resolve `ENGINEERING_STANDARDS.md` Section 5 permitted data-acquisition pathway for **People Search**.
3. Implement shared Pydantic input/output models, validators, and fail-closed error handling aligned with `actor01-profile/` architecture before live cloud benchmarking.
