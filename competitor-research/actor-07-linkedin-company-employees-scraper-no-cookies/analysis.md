# Actor 07 — Competitor Analysis: `Company Employees Scraper for LinkedIn | No Cookies` (`apimaestro/linkedin-company-employees-scraper-no-cookies`)

**Google Sheet Mapping:** S.No. `7` | Priority `P2.3` | Deadline `2026-12-11` | Category: **Company Employees**
**Current Portfolio Status (`ENGINEERING_STANDARDS.md`):** `PLANNED` (Live data acquisition assessment: `BLOCKED` under Section 5 — LinkedIn company employee search/roster endpoints are strictly auth-gated and rate-limited.)

---

## 1. Identity, Build & Runtime Configuration

| Attribute | Observed Value |
|---|---|
| **Apify Actor ID** | `cIdqlEvw6afc1do1p` |
| **Store URL** | https://apify.com/apimaestro/linkedin-company-employees-scraper-no-cookies |
| **Latest Build** | `0.1.57` (finished `2026-12-02T23:27:02.247Z`) |
| **Created / Last Modified** | `2025-04-19T14:40:17.329Z` / `2026-12-02T23:27:19.989Z` |
| **Template / Memory Range** | `python-start` / `128`–`1024` MB |
| **Default Run Options** | Memory `256` MB, Timeout `10800` s, `restartOnError=False` |
| **Categories** | `LEAD_GENERATION, SOCIAL_MEDIA` |
| **Source Code Hidden** | `True` |

---

## 2. Adoption, Reliability & Public Reviews

| Metric | Value |
|---|---|
| **Total Users** | `16,287` (7d: `463`, 30d: `666`, 90d: `1,035`) |
| **Total All-Time Runs** | `1,608,327` (Bookmarks: `126`) |
| **30-Day Runs Breakdown** | Total `91,066` — Succeeded `90,962` (**99.89%**), Failed `0`, Aborted `23`, Timed-Out `81` |
| **Review Score & Count** | **`2.92★`** across `18` reviews (5★=11, 4★=3, 3★=0, 2★=1, 1★=3) |

---

## 3. Input Schema Specification (`input-schema.json`)

**Required Fields:** `['identifier']`

| Field | Type | Required | Default / Prefill | Constraints | Description |
|---|---|---|---|---|---|
| `identifier` | `string` | Yes | `"https://www.linkedin.com/company/google/"` | — | Company name or LinkedIn URL (e.g., 'google', 'https://www.linkedin.com/company/google/') |
| `max_employees` | `integer` | No | `100` | `minimum=1` | Maximum number of employees to return (default: 100). Set to a very large number (e.g., 10000) to fetch all available employees. |
| `job_title` | `string` | No | `""` | — | Filter employees by job title. Supports boolean operators: use OR for multiple titles (e.g., 'CEO OR CTO'), quotes for exact match (e.g., '"VP of Engineering"'), - to exclude (e.g., 'engineer -intern'), and parentheses to group (e.g., '(CEO OR CTO) -intern'). Leave empty to get all employees. |

**Batch & Pagination Behavior:** Single company `identifier` per run; `max_employees` (`>=1`, default `100`, **no schema `maximum`**); optional boolean `job_title` filter (`OR`, quotes, `-`, parentheses).

---

## 4. Output Schema & Documented Fields

- **Formal Schema Availability:** `UNVERIFIED` — No JSON output preview in `README.md` and no `outputSchema` in `actorDefinition`.
- **Documented / Previewed Output Shape:** Prose mentions employee profile details, job titles, company information, and profile URL or URN for chaining into `linkedin-profile-detail`.
- **Verification Note:** Per `ENGINEERING_STANDARDS.md` Section 1, README output snippets are treated as **unverified competitor claims** until verified against an actual benchmark run output JSON.

---

## 5. Pricing Model & Benchmark Cost Profile

| Pricing Field | Value |
|---|---|
| **Active Pricing Model** | `PAY_PER_EVENT` |
| **Charged Event** | `apify-default-dataset-item` (`result` — `Single result in the default dataset.`) |
| **Unit Price (All Tiers)** | **`$0.010` / item** (`$10.00 / 1,000 items`) |
| **Apify Margin / Min Charge** | `20%` / `minimalMaxTotalChargeUsd: None` |
| **Minimal Controlled Benchmark Run (`1` item)** | **`$0.010`** (set `limit=1` / single identifier + `maxTotalChargeUsd` safety cap) |

---

## 6. Documented Limitations, Discrepancies & Parity Risks

- Tied for highest unit price (`$0.01/item` = `$10/1,000`), raised from `$0.006` in June 2025.
- Lowest review rating in the entire portfolio (`2.92` across 18 reviews: 3×1★, 1×2★, 3×4★, 11×5★) and highest `timeoutSecs` (`10800`s = 3h) with `81` 30-day timeouts.
- `max_employees` has no upper bound in schema; default `100` costs **`$1.00`** for a single default run.

---

## 7. Next Steps for Parity Implementation

1. Approve a minimal controlled competitor benchmark run (`<= 1–2` items, `maxTotalChargeUsd <= $0.05`) to capture verified competitor `output.json` and recursively map all actual field types.
2. Resolve `ENGINEERING_STANDARDS.md` Section 5 permitted data-acquisition pathway for **Company Employees**.
3. Implement shared Pydantic input/output models, validators, and fail-closed error handling aligned with `actor01-profile/` architecture before live cloud benchmarking.
