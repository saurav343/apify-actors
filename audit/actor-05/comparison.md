# Actor 05 Audit Comparison — `05-profile-batch` vs `apimaestro/linkedin-profile-batch-scraper-no-cookies-required`

**Our Actor:** [actors/05-profile-batch/actor.ts](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/actors/05-profile-batch/actor.ts) (`scoped-profile-batch`)  
**Competitor:** `apimaestro/linkedin-profile-batch-scraper-no-cookies-required` (`GOvL4O4RwFqsdIqXF`, build `0.1.138`, \$0.005/event)  
**Overall Verdict:** **`BLOCKED`** for live LinkedIn batch scraping; **`SYNTHETIC_TEST_PASSED`** on normalized slug batches, with **`FAILED`** dotted-slug validation and **`PARTIAL`** capacity/attribution parity.

---

## 1. Capability Comparison Matrix

| Capability | Competitor Classification | Competitor Evidence | Our Classification | Our Implementation |
|---|---|---|---|---|
| Live batch profile scraping (up to 1,000, no cookies) | `DOCUMENTED` | [README.md](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/competitor-research/public-research/actor-05-profile-batch-scraper-no-cookies-required/README.md) (no live run; accuracy `UNVERIFIED`) | `BLOCKED` | [source.ts](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/packages/core/src/source.ts#L46-L48) (`LIVE_SOURCE_BLOCKED`) |
| Input schema (`usernames` 1–1,000, `includeEmail`) | `DOCUMENTED` | [input-schema.json](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/competitor-research/public-research/actor-05-profile-batch-scraper-no-cookies-required/input-schema.json) | `PARTIAL` | [input_schema.json](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/actors/05-profile-batch/.actor/input_schema.json) (adds `sourceData`; omits `uniqueItems: true`; fails on dotted slugs) |
| Batch wrapper (`results`, `failedUsernames`, `totalProcessed`, `totalFailed`) | `DOCUMENTED` | [README.md](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/competitor-research/public-research/actor-05-profile-batch-scraper-no-cookies-required/README.md#L40-L68) (`output-schema.json` missing; one-row vs wrapper `UNKNOWN`) | `PARTIAL` | [profiles.ts](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/packages/domains/src/profiles.ts#L169-L172) (8 MiB single-input/single-row cap limits rich 1,000-profile batches) |
| Mixed identifier attribution & deduplication | `UNKNOWN` | [analysis.md](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/competitor-research/public-research/actor-05-profile-batch-scraper-no-cookies-required/analysis.md#L37) | `PARTIAL` | [profiles.ts](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/packages/domains/src/profiles.ts#L157-L168) |
| 6 sections & consent-gated `includeEmail` | `DOCUMENTED` | [README.md](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/competitor-research/public-research/actor-05-profile-batch-scraper-no-cookies-required/README.md#L10-L63) | `PARTIAL` | [profiles.ts](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/packages/domains/src/profiles.ts#L69-L97) |

---

## 2. Reproduced Bugs & Edge Cases (Direct Read-Only Probes)

1. **Dotted Slugs Crash Entire Batch (`INVALID_INPUT`)** — [profiles.ts](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/packages/domains/src/profiles.ts#L114-L116), [profile-company-utils.ts](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/packages/domains/src/profile-company-utils.ts#L99-L111)
   - **Reproduced:** `{ usernames: ["clara.moreau"], sourceData: controlledDataset }` aborted with `INVALID_INPUT` because `profileKey()` rejects `.`.

2. **Order-Dependent `entityIndex()` Duplicate Ambiguity** — [profile-company-utils.ts](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/packages/domains/src/profile-company-utils.ts#L134-L150)
   - **Reproduced:**
     - `profiles: [{ public_identifier: "dup", first_name: "A" }, { urn: "urn:li:fsd_profile:ACoAADup0001", public_identifier: "dup", first_name: "B" }]` threw `AMBIGUOUS_IDENTIFIER`, aborting the entire batch.
     - Reversing the two elements silently returned `"B"` with `totalProcessed: 1`.
     - Two profiles sharing the same `urn` but different `public_identifier` (`dup-1`, `dup-2`) silently returned the first record even when querying `dup-2`.

3. **Silent Cross-Alias Drop & Normalized Key Attribution** — [profiles.ts](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/packages/domains/src/profiles.ts#L157-L168)
   - **Reproduced:** `usernames: ["https://www.linkedin.com/in/syn-aarav-sharma/", "Syn-Aarav-Sharma", "urn:li:fsd_profile:ACoAAASynthetic01", "absent-user"]` returned `results` keyed by `"syn-aarav-sharma"` (lowercased), `failedUsernames: ["absent-user"]`, `totalProcessed: 1`, `totalFailed: 1`. The URN entry was silently dropped (neither in `results` nor `failedUsernames`).

4. **8 MiB Limit on 1,000-Profile Rich Batches (`DATA_LIMIT`)** — [source.ts](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/packages/core/src/source.ts#L6-L27), [engine.ts](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/packages/core/src/engine.ts#L10-L60)
   - **Reproduced:** 1,000 profiles with 9,000-byte `about` text failed with `DATA_LIMIT: Input exceeds the 8 MiB processing limit.` (and the single-row wrapper design is also constrained by `MAX_ROW_BYTES = 8 MiB`).

5. **Authorized Registry Batch Probe** — [registry.json](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/audit/fixtures/registry.json#L26-L86)
   - `usernames` containing both URL and slug forms of `saurav-kumar-017603455` plus `odai-ayyad`, `aiengineeautomation`, and `pushpendratips` against `sourceData: { profiles: [] }` deduplicated to `failedUsernames` length `4`, `totalProcessed: 0`, `totalFailed: 4`.
