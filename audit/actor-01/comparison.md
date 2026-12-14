# Actor 01 Audit Comparison — `01-profile-detail` vs `apimaestro/linkedin-profile-detail`

**Our Actor:** [actors/01-profile-detail/actor.ts](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/actors/01-profile-detail/actor.ts) (`scoped-profile-detail`)  
**Competitor:** `apimaestro/linkedin-profile-detail` (`VhxlqQXRwhW8H5hNV`, build `0.1.59`, \$0.005/item)  
**Overall Verdict:** **`BLOCKED`** for live LinkedIn acquisition; **`SYNTHETIC_TEST_PASSED`** for JSON processing with verified edge-case bugs (`FAILED` on dotted slugs and HTML full-section extraction).

---

## 1. Capability Comparison Matrix

| Capability | Competitor Classification | Competitor Evidence | Our Classification | Our Implementation |
|---|---|---|---|---|
| Live arbitrary profile scraping (no cookies) | `OBSERVED` | [output.json](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/actor-01/evidence/competitor/output.json) (Run `Y6hzd89MsikEKb7Ii`; accuracy `UNVERIFIED`) | `BLOCKED` | [source.ts](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/packages/core/src/source.ts#L46-L48) (`LIVE_SOURCE_BLOCKED`) |
| Input contract (`username`, `includeEmail`) | `DOCUMENTED` | [input-schema.json](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/competitor-research/public-research/actor-01-profile-detail/input-schema.json) | `PARTIAL` | [input_schema.json](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/actors/01-profile-detail/.actor/input_schema.json) (adds `sourceData`, `sourceHtml`; dotted slugs fail) |
| 6 top-level output sections & 28 `basic_info` keys | `OBSERVED` | [output.json](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/actor-01/evidence/competitor/output.json) | `SYNTHETIC_TEST_PASSED` | [profiles.ts](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/packages/domains/src/profiles.ts#L7-L35) (JSON mode only; `dataset_schema.json` omits nested schemas) |
| Authorized HTML parsing (`sourceHtml`) | `UNKNOWN` | Internal design (`sourceHtml` not in competitor) | `PARTIAL` | [profile-html.ts](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/packages/core/src/profile-html.ts#L44-L85) (8 `basic_info` keys only) |
| Dotted profile slug support (`john.doe`, `clara.moreau`) | `UNKNOWN` | Not tested on competitor | `FAILED` | [profile-company-utils.ts](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/packages/domains/src/profile-company-utils.ts#L99-L111) |
| Email inclusion (`includeEmail`) | `OBSERVED` | `includeEmail: true` emitted `email: null`; `false` is `UNKNOWN` | `PARTIAL` | [profiles.ts](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/packages/domains/src/profiles.ts#L69-L76) |
| Missing-data preservation & error handling | `UNKNOWN` | [analysis.md](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/competitor-research/public-research/actor-01-profile-detail/analysis.md) | `PARTIAL` | [profile-company-utils.ts](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/packages/domains/src/profile-company-utils.ts#L41-L72) |

---

## 2. Reproduced Bugs & Edge Cases (Direct Read-Only Probes)

1. **Dotted LinkedIn Slugs Rejected (`INVALID_INPUT`)** — [profile-company-utils.ts](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/packages/domains/src/profile-company-utils.ts#L99-L111)
   - **Reproduced:** `username: "clara.moreau"` and `"https://www.linkedin.com/in/clara.moreau/"` against [controlled-dataset.json](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/audit/fixtures/controlled-dataset.json#L88-L89) threw `INVALID_INPUT`, even though `clara.moreau` is in `controlled-dataset.json` and `parseOwnedProfileHtml()` parses `john.doe` into `public_identifier: "john.doe"` (which `profileDetail` then rejects with `INVALID_INPUT`).
   - **Fix:** Allow interior periods in slug regex: `/^[\p{L}\p{N}](?:[\p{L}\p{N}_-]|\.(?=[\p{L}\p{N}_-]))*$/u`.

2. **HTML Extraction Drops 6 Structured JSON-LD Sections** — [profile-html.ts](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/packages/core/src/profile-html.ts#L69-L84)
   - **Reproduced:** Executing Actor 01 with [profile.html](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/actor01-profile/fixtures/profile.html#L29-L88) returned only 8 `basic_info` keys. It silently dropped `address` (location), `worksFor` (`experience[]` + `current_company`), `alumniOf` (`education[]` + `top_education_school`), `knowsAbout` (`top_skills`), `hasCredential` (`certifications[]`), and `knowsLanguage` (`languages[]`).
   - **Fix:** Map those Schema.org `Person` fields in `parseOwnedProfileHtml()`.

3. **Scheme-less `profile_url` Triggers `INVALID_OUTPUT` (HTTP 500)** — [profile-company-utils.ts](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/packages/domains/src/profile-company-utils.ts#L44-L50), [profiles.ts](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/packages/domains/src/profiles.ts#L94-L95)
   - **Reproduced:** Record `{ profile_url: "linkedin.com/in/no-scheme" }` matched `profileKey()`, then `project()` dropped `profile_url` (because `new URL()` throws without `https://`), leaving `basicInfo` empty and failing `dataset_schema.json` `required: ["basic_info"]` with `INVALID_OUTPUT` (mapped to HTTP 500 in [server.ts](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/packages/backend/src/server.ts#L107)).
   - **Fix:** Normalize scheme-less LinkedIn URLs before projection.

4. **Additional HTML & Indexing Defects**
   - `m.linkedin.com` canonical URL rejected (`UNSUPPORTED_PROFILE_HTML`, [profile-html.ts](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/packages/core/src/profile-html.ts#L15)).
   - Percent-encoded slug `jos%C3%A9` is not decoded in `public_identifier` ([profile-html.ts](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/packages/core/src/profile-html.ts#L69)).
   - `og:image` fallback is skipped when `person.image` is an invalid URL object (`??` precedes `linkedinImage()` validation, [profile-html.ts](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/packages/core/src/profile-html.ts#L76)).
   - `meta[property="profile:first_name"]` / `profile:last_name` are ignored without JSON-LD ([profile-html.ts](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/packages/core/src/profile-html.ts#L70-L77)).
   - Whitespace-only `sourceHtml: "   "` falls through to `LIVE_SOURCE_BLOCKED` ([source.ts](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/packages/core/src/source.ts#L40)).
   - `entityIndex()` is order-dependent on duplicate records (`[no-urn, with-urn]` throws `AMBIGUOUS_IDENTIFIER`, whereas `[with-urn, no-urn]` silently returns the second row; [profile-company-utils.ts](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/packages/domains/src/profile-company-utils.ts#L134-L150)).
   - `includeAuthorizedEmail()` ignores whitespace-padded emails, omits `email` instead of emitting `null` when unauthorized/missing (`includeEmail: true`), and lets root `email_authorized: true` override `basic_info.email_authorized: false` ([profiles.ts](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/packages/domains/src/profiles.ts#L69-L76)).

---

## 3. Data Provenance & Authorized Registry Check

- All 4 `authorized_real` identifiers in [registry.json](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/audit/fixtures/registry.json#L26-L86) (`saurav-kumar-017603455`, `odai-ayyad`, `aiengineeautomation`, `pushpendratips`) fail closed with `LIVE_SOURCE_BLOCKED` when `sourceData` is omitted.
- Feeding [competitor/output.json](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/actor-01/evidence/competitor/output.json) into Actor 01 preserves all 6 sections and 28 `basic_info` keys (`""`, `[]`, `null`), except `profile_url`, `profile_picture_url`, `background_picture_url`, `top_education_school.url/logo_url`, `company_linkedin_url`, `skills_url`, `school_linkedin_url`, `school_logo_url` are dropped on the redacted artifact because placeholder strings (`"<REDACTED_URL>"`) fail `URL` validation (expected sanitizer behavior).
