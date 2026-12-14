# Actor 05 — Competitor Analysis: `Profile Details Batch Scraper for LinkedIn + EMAIL (No Cookies)` (`apimaestro/linkedin-profile-batch-scraper-no-cookies-required`)

**Google Sheet Mapping:** S.No. `5` | Priority `P2.1` | Deadline `2026-12-11` | Category: **Profile Details (Batch)**
**Current Portfolio Status (`ENGINEERING_STANDARDS.md`):** `PLANNED` (Live data acquisition assessment: `BLOCKED` under Section 5 (same arbitrary LinkedIn profile extraction constraint as Actor 01; batch concurrency multiplies rate-limit exposure).)

---

## 1. Identity, Build & Runtime Configuration

| Attribute | Observed Value |
|---|---|
| **Apify Actor ID** | `GOvL4O4RwFqsdIqXF` |
| **Store URL** | https://apify.com/apimaestro/linkedin-profile-batch-scraper-no-cookies-required |
| **Latest Build** | `0.1.138` (finished `2026-12-02T23:36:23.295Z`) |
| **Created / Last Modified** | `2024-12-18T10:32:53.564Z` / `2026-12-02T23:36:28.746Z` |
| **Template / Memory Range** | `js` / `128`–`1024` MB |
| **Default Run Options** | Memory `256` MB, Timeout `3600` s, `restartOnError=False` |
| **Categories** | `SOCIAL_MEDIA, LEAD_GENERATION, JOBS` |
| **Source Code Hidden** | `True` |

---

## 2. Adoption, Reliability & Public Reviews

| Metric | Value |
|---|---|
| **Total Users** | `12,525` (7d: `190`, 30d: `470`, 90d: `1,021`) |
| **Total All-Time Runs** | `10,072,539` (Bookmarks: `143`) |
| **30-Day Runs Breakdown** | Total `434,977` — Succeeded `434,779` (**99.95%**), Failed `153`, Aborted `28`, Timed-Out `17` |
| **Review Score & Count** | **`4.38★`** across `15` reviews (5★=9, 4★=5, 3★=1, 2★=0, 1★=0) |

---

## 3. Input Schema Specification (`input-schema.json`)

**Required Fields:** `['usernames']`

| Field | Type | Required | Default / Prefill | Constraints | Description |
|---|---|---|---|---|---|
| `usernames` | `array` | Yes | `["neal-mohan"]` | `minItems=1`, `maxItems=1000`, `uniqueItems=True` | List of LinkedIn profile identifiers. You can use either: -Usernames (e.g., 'neal-mohan')  -profile URLs (e.g., 'https://www.linkedin.com/in/neal-mohan') |
| `includeEmail` | `boolean` | No | `false` | — | Whether to include email address in the profile data extraction if available |

**Batch & Pagination Behavior:** Batch array `usernames` (`1`–`1000` items, `uniqueItems: true`). No pagination parameters.

---

## 4. Output Schema & Documented Fields

- **Formal Schema Availability:** Partial Output Format JSON in `README.md`; no formal `outputSchema` in `actorDefinition`.
- **Documented / Previewed Output Shape:** README shows `{ "results": { "<username>": { "basic_info": {"location": {"country", "city", "full"}}, "experience": [...], "education": [...] } }, "failedUsernames": [], "totalProcessed": 1, "totalFailed": 0 }`.
- **Verification Note:** Per `ENGINEERING_STANDARDS.md` Section 1, README output snippets are treated as **unverified competitor claims** until verified against an actual benchmark run output JSON.

---

## 5. Pricing Model & Benchmark Cost Profile

| Pricing Field | Value |
|---|---|
| **Active Pricing Model** | `PAY_PER_EVENT` |
| **Charged Event** | `apify-default-dataset-item` (`profile` — `Single profile in the default dataset.`) |
| **Unit Price (All Tiers)** | **`$0.005` / item** (`$5.00 / 1,000 items`) |
| **Apify Margin / Min Charge** | `20%` / `minimalMaxTotalChargeUsd: None` |
| **Minimal Controlled Benchmark Run (`1` item)** | **`$0.005`** (set `limit=1` / single identifier + `maxTotalChargeUsd` safety cap) |

---

## 6. Documented Limitations, Discrepancies & Parity Risks

- Only Actor in the 20-Actor suite built on `templateId: "js"` (all other 19 use `python-start`).
- README has internal batch-limit contradictions: Key Features & Limitations state `1000` profiles, Usage Example #2 title says `Maximum batch (100 profiles)`, and its JSON snippet ends with `profile500`.
- README Output Format shows a single summary object (`results` map + `failedUsernames`), whereas `pricing.json` bills per `apify-default-dataset-item` (`profile`: 'Single profile in the default dataset'). Needs live run verification to confirm whether dataset emits 1 wrapper item or N profile items.
- Highest 30-day failed count in suite (`153` FAILED out of `434,977` runs, still `99.95%` succeeded).

---

## 7. Next Steps for Parity Implementation

1. Approve a minimal controlled competitor benchmark run (`<= 1–2` items, `maxTotalChargeUsd <= $0.05`) to capture verified competitor `output.json` and recursively map all actual field types.
2. Resolve `ENGINEERING_STANDARDS.md` Section 5 permitted data-acquisition pathway for **Profile Details (Batch)**.
3. Implement shared Pydantic input/output models, validators, and fail-closed error handling aligned with `actor01-profile/` architecture before live cloud benchmarking.
