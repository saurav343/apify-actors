# LinkedIn Actor acceptance with supplied inputs

13 December 2026 IST. Chrome exercised the actual Studio form and local API for all 20 Actors. All 60 selector-only requests returned the API's HTTP 422 `LIVE_SOURCE_BLOCKED` response. A separate replay with empty offline collections exercised the handlers. There were 56 HTTP 200 responses with empty results or missing-record envelopes and four expected `RECORD_NOT_FOUND` responses from Actor 01. The 60 local requests took 24 ms median and 29 ms p95 from browser interaction to response. The Node verification process peaked at about 151 MiB RSS. Live latency, memory, completeness and accuracy are unmeasured. No acquisition endpoint was called, so there is no live acquisition success rate. [Raw requests and results](../test-results/actor-input-acceptance/studio-runs.json)

The fixture registry records confirmed owner consent for all four profiles and project-owner confirmation of Community Management approval. It also records the supplied Page, post, job, and three search terms. The short link returned HTTP 301 to a LinkedIn post URL. Its path exposed post ID `7536694111009943553` and suggested `urn:li:share:7536694111009943553`. The probe made no request to the post destination. Post API identity, Page administrator role, employer permission and participant-data permission remain unverified. The Page lookup command stopped locally at `APPROVED_TOKEN_REQUIRED`, so a numeric organization ID is pending. [Fixture registry](fixtures/registry.json) · [Redirect evidence](../test-results/actor-input-acceptance/post-resolution.json) · [Page preflight](../test-results/actor-input-acceptance/community-preflight.json)

## Per-Actor results

The 40 originals matched their saved hashes. The reference library contains eight readable output examples, eight malformed output JSON files and four empty output JSON files. The per-Actor evidence includes the exact payloads, reference file paths and hashes, local response times, output gaps, retests, and previous export evidence. Local contract checks used the existing partial or unknown classifications. All live statuses remain `BLOCKED`, with zero acquired records and zero live exports. The 120 prior validated files are synthetic evidence across all six formats. [Actor-level evidence](../test-results/actor-input-acceptance/actor-results.json) · [Reference gap matrix](actor-reference-gap-matrix.json) · [Previous export validation](../test-results/linkedin-scope/exports/export-validation.json)

| Actor | Actual local input | Requests | Output contract | Remaining acquisition requirement |
| --- | --- | ---: | --- | --- |
| 01 Profile Details | All four profile URLs individually | 4 | Partial | Approved member-profile reads and a verified Person ID for each profile |
| 02 Company Details | Pashupatastra Page URL in the identifier array | 1 | Partial | Organization Lookup grant, local OAuth token and role for restricted fields |
| 03 Profile Search | All three terms individually as `current_job_title` | 3 | Unknown | Approved member search access over the requested corpus and filters |
| 04 Company Search | `Pashupatastra` as `keyword` | 1 | Unknown | Organization keyword and filter search access. Vanity lookup covers an exact Page |
| 05 Profile Batch | All four URLs individually and in one batch | 5 | Partial | Approved member-profile reads and verified Person IDs across the batch |
| 06 Profile Full Sections | All four URLs individually and in one batch | 5 | Unknown | Approved full-section profile access for each consenting member |
| 07 Company Employees | Pashupatastra Page URL | 1 | Unknown | A permitted employee roster, verified employment and permission for person-level fields |
| 08 Company Posts Batch | Pashupatastra as a one-item batch | 1 | Unknown | Approved Page token and role. A second managed Page is needed to verify a distinct-Page batch |
| 09 Profile Posts | All four profile URLs individually | 4 | Partial | Granted member-feed read, consent and verified author URNs |
| 10 Mass Profile Posts | Four singles, one four-URL batch and one comma-separated four-URL batch | 6 | Partial | Granted member-feed read for all four and verified author URNs |
| 11 Posts Search | Three keywords individually and an OR query accepted by the local handler | 4 | Unknown | Permitted LinkedIn index and approved query scope |
| 12 Company Posts | Pashupatastra Page URL using recent ordering | 1 | Unknown | Approved Page role and token with organization social read |
| 13 Post Details | Resolved post URL and numeric post ID | 2 | Partial | Post-read grant and verified typed post identity in the permitted scope |
| 14 Jobs Search | Three terms individually and one combined query. The local handler used its `Worldwide` default | 4 | Partial | A permitted LinkedIn jobs search source and a location or geo ID for the reference-defined query |
| 15 Job Details | LinkedIn job URL and ID `4474153170` | 2 | Partial | LinkedIn listing read access and applicable employer permission |
| 16 Profile Reactions | All four URLs individually and in one batch | 5 | Unknown | Consented member activity access for reactions within an approved post scope |
| 17 Post Reactions | Resolved post URL and post ID with the `ALL` filter | 2 | Partial | Social feed read grant on the target post and permission for participant data |
| 18 Profile Comments | All four URLs individually and in one batch | 5 | Partial | Consented author-level comment access and verified parent-post identities |
| 19 Post Comments and Replies | Resolved post URL and post ID | 2 | Partial | Scoped comment and reply read grant and permission for participant data |
| 20 Post Reshares | Resolved post URL and post ID | 2 | Unknown | Permission and an API that can enumerate reshares for the original post |

## Fixes and retests

- Actors 08, 10, 13, 15, 16, 17, 18, 19 and 20 accepted comma-separated identifiers in their local handlers, while Studio rejected rows containing multiple URLs or mixed identifiers. Studio now validates each identifier and enforces the cap on the expanded count. Nine cases reproduced the failure and all ten focused checks passed after the fix. The Chrome run submitted all four real profile URLs in a single Actor 10 row. [Before](../test-results/actor-input-acceptance/batch-before.json) · [After](../test-results/actor-input-acceptance/batch-after.json) · [Batch screenshot](../test-results/actor-input-acceptance/10-mass-profile-posts.png)
- The separate managed-Page probe required a numeric organization ID even when given a valid Page URL. It now accepts the Page URL, resolves it through the official vanity-name finder, and checks the Page role before reading content. Both regression tests failed before the fix and passed afterward. The actual Pashupatastra command verified the local token gate. [Before](../test-results/actor-input-acceptance/page-lookup-before.json) · [After](../test-results/actor-input-acceptance/page-lookup-after.json) · [Local OAuth setup and next command](../research/data-acquisition/linkedin-community-pilot.md#2-run-the-first-permitted-read)
- 191 tests passed, including the 174 baseline checks. The existing registry test now expects four confirmed owner consents and still asserts that live acquisition fails closed. Typecheck, the Studio build and all 20 standalone smoke tests passed. [Current suite](../test-results/actor-input-acceptance/suite.json) · [Standalone results](../test-results/standalone-summary.json)
