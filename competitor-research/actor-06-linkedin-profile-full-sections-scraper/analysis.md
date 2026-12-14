# Actor 06 — Competitor Analysis: `Profile Full Sections Scraper for LinkedIn + EMAIL | No Cookies` (`apimaestro/linkedin-profile-full-sections-scraper`)

**Google Sheet Mapping:** S.No. `6` | Priority `P2.2` | Deadline `2026-12-11` | Category: **Profile Details (Full Sections)**
**Current Portfolio Status (`ENGINEERING_STANDARDS.md`):** `PLANNED` (Live data acquisition assessment: `BLOCKED` under Section 5 — full sections (especially recommendations, endorsements, honors, locale variants) require authenticated LinkedIn sessions or commercial data APIs.)

---

## 1. Identity, Build & Runtime Configuration

| Attribute | Observed Value |
|---|---|
| **Apify Actor ID** | `5fajYOBUfeb6fgKlB` |
| **Store URL** | https://apify.com/apimaestro/linkedin-profile-full-sections-scraper |
| **Latest Build** | `0.1.127` (finished `2026-12-02T23:38:46.717Z`) |
| **Created / Last Modified** | `2025-04-26T11:12:15.999Z` / `2026-12-02T23:38:55.936Z` |
| **Template / Memory Range** | `python-start` / `128`–`1024` MB |
| **Default Run Options** | Memory `256` MB, Timeout `7200` s, `restartOnError=False` |
| **Categories** | `AUTOMATION, LEAD_GENERATION` |
| **Source Code Hidden** | `True` |

---

## 2. Adoption, Reliability & Public Reviews

| Metric | Value |
|---|---|
| **Total Users** | `4,096` (7d: `174`, 30d: `331`, 90d: `672`) |
| **Total All-Time Runs** | `3,050,887` (Bookmarks: `66`) |
| **30-Day Runs Breakdown** | Total `125,793` — Succeeded `125,744` (**99.96%**), Failed `4`, Aborted `30`, Timed-Out `15` |
| **Review Score & Count** | **`5★`** across `8` reviews (5★=8, 4★=0, 3★=0, 2★=0, 1★=0) |

---

## 3. Input Schema Specification (`input-schema.json`)

**Required Fields:** `[]`

| Field | Type | Required | Default / Prefill | Constraints | Description |
|---|---|---|---|---|---|
| `usernames` | `array` | No | prefill: `["neal-mohan", "satyanadella"]` | `minItems=1`, `maxItems=500`, `uniqueItems=True` | LinkedIn profile usernames or URLs for batch processing (e.g., 'neal-mohan' from linkedin.com/in/neal-mohan). Use this for processing multiple profiles at once. |
| `includeEmail` | `boolean` | No | `false` | — | Whether to include email address in the profile data extraction if available |
| `locale` | `string` | No | `""` | — | Return profile fields (headline, name) in the specified language when the profile owner has set them up in that locale. Format: `<lang>-<COUNTRY>` (e.g: `es-ES`, `fr-FR`). Don't know your locale code? Look it up here: https://simplelocalize.io/data/locales/. Default is English |

**Batch & Pagination Behavior:** Batch array `usernames` (`1`–`500` items, `uniqueItems: true`) plus optional `locale` (`<lang>-<COUNTRY>`). No pagination.

---

## 4. Output Schema & Documented Fields

- **Formal Schema Availability:** `UNVERIFIED` — No JSON output preview in `README.md` and no `outputSchema` in `actorDefinition`.
- **Documented / Previewed Output Shape:** Prose advertises 8 detailed sections: Skills (with endorsement counts), Languages (with proficiency levels), Education, Experience, Certifications, Projects, Recommendations, Honors & Awards + Email.
- **Verification Note:** Per `ENGINEERING_STANDARDS.md` Section 1, README output snippets are treated as **unverified competitor claims** until verified against an actual benchmark run output JSON.

---

## 5. Pricing Model & Benchmark Cost Profile

| Pricing Field | Value |
|---|---|
| **Active Pricing Model** | `PAY_PER_EVENT` |
| **Charged Event** | `apify-default-dataset-item` (`result` — `$5 per 1000 Profiles with full sections + email searches`) |
| **Unit Price (All Tiers)** | **`$0.010` / item** (`$10.00 / 1,000 items`) |
| **Apify Margin / Min Charge** | `20%` / `minimalMaxTotalChargeUsd: None` |
| **Minimal Controlled Benchmark Run (`1` item)** | **`$0.010`** (set `limit=1` / single identifier + `maxTotalChargeUsd` safety cap) |

---

## 6. Documented Limitations, Discrepancies & Parity Risks

- **Pricing description mismatch:** `apify-default-dataset-item` description text says `"$5 per 1000 Profiles with full sections + email searches"`, but actual `eventTieredPricingUsd` is **`$0.01` (`$10 / 1,000`)** — double Actor 01/05.
- README usage example contains a broken URL (`https://www.linkedin.com/company/neal-mohan/` uses `/company/` instead of `/in/`).
- `required` is `[]` in `input-schema.json` even though `usernames` is the sole target field (and has no `default`, only `prefill`).

---

## 7. Next Steps for Parity Implementation

1. Approve a minimal controlled competitor benchmark run (`<= 1–2` items, `maxTotalChargeUsd <= $0.05`) to capture verified competitor `output.json` and recursively map all actual field types.
2. Resolve `ENGINEERING_STANDARDS.md` Section 5 permitted data-acquisition pathway for **Profile Details (Full Sections)**.
3. Implement shared Pydantic input/output models, validators, and fail-closed error handling aligned with `actor01-profile/` architecture before live cloud benchmarking.
