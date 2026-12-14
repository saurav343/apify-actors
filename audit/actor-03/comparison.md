# Actor 03 Audit Comparison — `03-profile-search` vs `apimaestro/linkedin-profile-search-scraper`

**Our Actor:** [actors/03-profile-search/actor.ts](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/actors/03-profile-search/actor.ts) (`scoped-profile-search`)  
**Competitor:** `apimaestro/linkedin-profile-search-scraper` (`pIyH7237rHZBxoO7q`, build `0.0.38`, \$0.005/item)  
**Overall Verdict:** **`BLOCKED`** for live LinkedIn search; **`SYNTHETIC_TEST_PASSED`** for basic ASCII filtering, with **`FAILED`** schema parity and search-edge-case bugs.

---

## 1. Capability Comparison Matrix

| Capability | Competitor Classification | Competitor Evidence | Our Classification | Our Implementation |
|---|---|---|---|---|
| Live arbitrary people search (no cookies) | `DOCUMENTED` | [README.md](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/competitor-research/public-research/actor-03-profile-search-scraper/README.md) (no live run; accuracy `UNVERIFIED`) | `BLOCKED` | [source.ts](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/packages/core/src/source.ts#L46-L48) (`LIVE_SOURCE_BLOCKED`) |
| 6-field search input (`firstname`, `lastname`, `location`, `current_job_title`, `max_profiles`, `include_email`) | `DOCUMENTED` | [input-schema.json](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/competitor-research/public-research/actor-03-profile-search-scraper/input-schema.json) | `PARTIAL` | [input_schema.json](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/actors/03-profile-search/.actor/input_schema.json) (adds `sourceData`; omits `""` defaults; accepts `'---'`) |
| Output schema vs emitted row contract | `UNKNOWN` | [output-schema.json](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/competitor-research/public-research/actor-03-profile-search-scraper/output-schema.json) (`NO_PUBLISHED_RESULT_SCHEMA_FOUND`) | `FAILED` | [dataset_schema.json](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/actors/03-profile-search/.actor/dataset_schema.json) vs [profiles.ts](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/packages/domains/src/profiles.ts#L145-L148) |
| Filter matching (name, geography, current title) | `DOCUMENTED` | [README.md](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/competitor-research/public-research/actor-03-profile-search-scraper/README.md) | `PARTIAL` | [profiles.ts](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/packages/domains/src/profiles.ts#L99-L141) |
| `max_profiles` limit (1–5000, default 100) | `DOCUMENTED` | [input-schema.json](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/competitor-research/public-research/actor-03-profile-search-scraper/input-schema.json#L21-L29) | `SYNTHETIC_TEST_PASSED` | [profiles.ts](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/packages/domains/src/profiles.ts#L131-L149) |
| Sorting & pagination | `UNKNOWN` | [analysis.md](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/competitor-research/public-research/actor-03-profile-search-scraper/analysis.md#L13-L15) (no caller page field) | `MISSING` | Returns source insertion order up to `max_profiles` |
| Duplicate suppression | `UNKNOWN` | Undocumented | `PARTIAL` | [profiles.ts](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/packages/domains/src/profiles.ts#L142-L144) (drops dotted-slug records lacking `urn`) |
| Consent-gated email (`include_email`) | `DOCUMENTED` | [README.md](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/competitor-research/public-research/actor-03-profile-search-scraper/README.md#L11) | `PARTIAL` | [profiles.ts](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/packages/domains/src/profiles.ts#L69-L76) |

---

## 2. Reproduced Bugs & Edge Cases (Direct Read-Only Probes)

1. **`dataset_schema.json` Mismatches Actual Output** — [dataset_schema.json](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/actors/03-profile-search/.actor/dataset_schema.json#L4-L26), [profiles.ts](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/packages/domains/src/profiles.ts#L145-L148)
   - **Reproduced:** `profileSearch()` emits 12 flat `identityFields` keys (`fullname`, `first_name`, `last_name`, `headline`, `public_identifier`, `profile_url`, `profile_picture_url`, `location`, `urn`, `current_company`, `current_job_title`, `current_company_urn`), whereas `dataset_schema.json` declares `{ basic_info, profile_url, experience }`. Eleven emitted keys are undeclared in the schema, while `basic_info` and `experience` are never emitted.
   - **Fix:** Align `dataset_schema.json` with the flat output contract (or emit nested `basic_info`/`experience` once competitor output is observed).

2. **Dotted-Slug Profiles Silently Dropped When `urn` Is Absent** — [profiles.ts](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/packages/domains/src/profiles.ts#L142-L143)
   - **Reproduced:** Searching `firstname: "Clara"` on `{ basic_info: { public_identifier: "clara.moreau", profile_url: "https://www.linkedin.com/in/clara.moreau/", first_name: "Clara", last_name: "Moreau" } }` returned `[]` because `profileAliases()` returned `[]` and `!profiles.length` skipped the matched record.

3. **Diacritic Search Mismatch** — [profile-company-utils.ts](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/packages/domains/src/profile-company-utils.ts#L14-L16)
   - **Reproduced:** Against [controlled-dataset.json](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/audit/fixtures/controlled-dataset.json#L109-L152), `{ firstname: "Jose" }`, `{ lastname: "Garcia" }`, and `{ lastname: "Muller" }` all returned `[]` instead of matching `José García-López` and `Lukas Müller`.
   - **Fix:** Strip combining diacritic marks (`NFKD` + `/\p{Mn}+/gu`) during search tokenization.

4. **Current Job Title & Location Matching Defects** — [profiles.ts](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/packages/domains/src/profiles.ts#L99-L112), [profiles.ts](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/packages/domains/src/profiles.ts#L138)
   - **Reproduced:**
     - Profile with two current roles (`CEO`, then `Board Member`, both `is_current: true`) missed `{ current_job_title: "Board Member" }` (`rows: []`).
     - Profile with `{ title: "CEO", duration: "2023 - Present" }` (no `is_current`) missed `{ current_job_title: "CEO" }` (`rows: []`).
     - Location query `"United States Austin"` falsely matched Maya Patel because `full` + `city` + `country` are concatenated into one string (`"... united states austin united states us"`).
     - Location query `"560001"` missed Aarav Sharma because `postal_code` is excluded from `locationText`.
     - `{ firstname: "Incomplete" }` missed `syn-incomplete-10` (`fullname: "Incomplete Member"`, no `first_name`).
     - `{ firstname: "---" }` succeeded validation and returned `[]` instead of `INVALID_INPUT`.
