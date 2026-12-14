# Actor 01 — Feature Gap Analysis (`actor01-profile` vs `apimaestro/linkedin-profile-detail`)

**Benchmark Evidence:** Competitor Run `Y6hzd89MsikEKb7Ii` (`d:\dataset_linkedin-profile-detail_2026-12-10_10-15-47-403.json`) vs Our Actor `T6jTrwGtGhl3b4AxC` ([profile.py](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/actor01-profile/src/models/profile.py))

**Overall Live Parity:** `0 / 6` sections `VERIFIED` (**`BLOCKED`** on live data acquisition).

---

## 1. Critical Blocker (Dependency #1)

| Capability | Competitor Observed | Our Actor Current Status | Gap |
|---|---|---|---|
| Live arbitrary profile extraction without customer cookies | Returned full live profile record (`Response status: 200` in 1.95s) | `BLOCKED` (`SOURCE_UNAVAILABLE` in runs `eMZGHqy8VCf7IbBsp`, `ibhh3vYeR9airglL7`) | Missing permitted live `ProfileSource` under Section 5 constraints (no paid third-party APIs, no Bright Data, no cookies/auth bypass) |
| Live email discovery | Field `basic_info.email` present (`null` even with `includeEmail: true` on tested profile) | `BLOCKED` (live) / `PARTIAL` (consent-gated input `consentedEmail` & OAuth `email_verified`) | No permitted email lookup source for arbitrary profiles |

---

## 2. Input Contract Comparison

| Parameter | Competitor (`Y6hzd89MsikEKb7Ii`) | Our Actor ([input_schema.json](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/actor01-profile/.actor/input_schema.json)) | Status |
|---|---|---|---|
| `username` | String (slug, URL, or URN) | String (slug, URL, or URN) | `SYNTHETIC_TEST_PASSED` |
| `includeEmail` | Boolean (default `false`) | Boolean (default `false`) | `SYNTHETIC_TEST_PASSED` |
| Extra MVP fields | None (2 inputs total) | 5 extra fields (`dataSource`, `sourceHtml`, `consentedEmail`, `allowFixtureFallback`, `linkedinAccessToken`) | `PARTIAL` (MVP scaffolding exposed in UI) |

---

## 3. Top-Level Output Structure & Field Gaps

Competitor returns **6 top-level keys**: `basic_info`, `experience`, `education`, `projects`, `certifications`, `languages`.
Our Actor returns a flat `ProfileRecord` with **21 root keys** and lacks `basic_info` nesting and `projects`.

### 3.1 `basic_info` (28 Observed Keys)

| # | Competitor Key | Competitor Type | Our Equivalent | Status |
|---|---|---|---|---|
| 1 | `fullname` | `string` | `fullName` (root) | `SCHEMA_READY` / `SYNTHETIC_TEST_PASSED` |
| 2 | `first_name` | `string` | `firstName` (root) | `SCHEMA_READY` / `SYNTHETIC_TEST_PASSED` |
| 3 | `last_name` | `string` | `lastName` (root) | `SCHEMA_READY` / `SYNTHETIC_TEST_PASSED` |
| 4 | `headline` | `string` | `headline` (root) | `SCHEMA_READY` / `SYNTHETIC_TEST_PASSED` |
| 5 | `public_identifier` | `string` | `username` (root) | `SCHEMA_READY` / `SYNTHETIC_TEST_PASSED` |
| 6 | `profile_url` | `string` | `profileUrl` (root) | `SCHEMA_READY` / `SYNTHETIC_TEST_PASSED` |
| 7 | `profile_picture_url` | `string` | `profilePicture` (root) | `SCHEMA_READY` / `SYNTHETIC_TEST_PASSED` |
| 8 | `about` | `string` (`""` when empty) | `about` (`null` when empty) | `SCHEMA_READY` / `SYNTHETIC_TEST_PASSED` |
| 9 | `location` | `object` (`country`, `city`, `full`, `postal_code`, `country_code`) | `location` (`string \| null`) | `PARTIAL` |
| 10 | `creator_hashtags` | `array<string>` | — | `MISSING` |
| 11 | `is_creator` | `boolean` | — | `MISSING` |
| 12 | `is_influencer` | `boolean` | — | `MISSING` |
| 13 | `is_premium` | `boolean` | — | `MISSING` |
| 14 | `open_to_work` | `boolean` | — | `MISSING` |
| 15 | `created_timestamp` | `integer` (unix ms) | — | `MISSING` |
| 16 | `show_follower_count` | `boolean` | — | `MISSING` |
| 17 | `background_picture_url` | `string` | — | `MISSING` |
| 18 | `memorialized` | `boolean` | — | `MISSING` |
| 19 | `is_top_voice` | `boolean` | — | `MISSING` |
| 20 | `primary_locale` | `string` | — | `MISSING` |
| 21 | `urn` | `string` | `urn` (`null` for slug input) | `PARTIAL` |
| 22 | `follower_count` | `integer` | — | `MISSING` |
| 23 | `connection_count` | `integer` | — | `MISSING` |
| 24 | `top_education_school` | `object` (`name`, `urn`, `url`, `logo_url`) | — | `MISSING` |
| 25 | `current_company` | `string` | — | `MISSING` |
| 26 | `current_company_urn` | `string` | — | `MISSING` |
| 27 | `top_skills` | `array<string>` | `skills` (root) | `PARTIAL` |
| 28 | `email` | `string \| null` | `email` (consent-gated) | `PARTIAL` / `BLOCKED` (live) |

### 3.2 Remaining Sections

- **`experience[]`**: Missing `duration`, `is_current`, `skills[]`, `skills_url`, and structured `start_date`/`end_date` `{year, month}` objects; our keys are camelCase (`companyName`, `companyUrl`, `startDate`, `endDate`). Status: `PARTIAL`.
- **`education[]`**: Missing `degree_name`, `duration`, `school_logo_url`, `school_id`, and structured `{year}` date objects. Status: `PARTIAL`.
- **`projects[]`**: Missing entirely (`name`, `description`, `is_current`). Status: `MISSING`.
- **`certifications[]`**: Schema uses `authority` and `issuedDate` instead of `issuer` and `issued_date`. Status: `PARTIAL`.
- **`languages[]`**: Schema uses `name` instead of `language`. Status: `PARTIAL`.
