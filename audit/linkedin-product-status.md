# LinkedIn product status

The default Studio flow accepts each Actor’s LinkedIn inputs. Offline handling uses explicitly supplied records. The NYC adapter is a disabled-by-default experiment with its own evidence.

| Completion measure | Actors | Evidence |
| --- | ---: | --- |
| Processing engines | 20/20 | Local synthetic suite and standalone runs |
| Studio forms | 20/20 | Chrome and loopback API |
| Export functionality | 20/20 | 120 locally generated files independently parsed |
| Complete competitor parity | 0/20 | Output contracts have partial or unknown evidence |
| Actual LinkedIn acquisition | 0/20 | All selector-only requests returned `LIVE_SOURCE_BLOCKED` |
| Fully verified LinkedIn Actors | 0/20 | Live accuracy and acceptance tests await a permitted source |

## Execution path

Studio validates and sends the Actor-specific selectors to `POST /api/actors/{id}/run`. The backend checks the selected source before the Actor runs. Selector-only requests reach the LinkedIn source gate. Offline requests load and validate the supplied JSON or supported profile HTML, run the Actor-specific handler and validate the result. Studio displays and exports the returned rows. Duration and provenance displayed for an experimental run belong to that source.

TypeScript suite passed 174 tests with all 171 baseline tests present. Sources for the required permissions and data are described in the [acquisition review](../research/data-acquisition/linkedin-capability-access.md).

| Actor | Intended selectors | Output contract | Remaining live behavior | Access or data needed |
| --- | --- | --- | --- | --- |
| 01-profile-detail | Member URL, username or permitted Person ID | PARTIAL | Live profile history, extended fields, and per-member batch completeness. | Approved member profile read access, consent and verified URL-to-Person-ID resolution for each requested member. |
| 02-company-detail | Company URLs, slugs or organization IDs | PARTIAL | Full company fields, funding and employee counts need source coverage beyond basic lookup. | Approved Organization Lookup access. A qualifying organization role is needed for restricted fields. |
| 03-profile-search | Name, location and current job title filters | UNKNOWN | Cross-member discovery, ranking, completeness and upstream paging. | A permitted searchable member corpus or an approved search integration covering these filters and export. |
| 04-company-search | Keyword, industry, location, size and page controls | UNKNOWN | Keyword discovery, platform ranking and live filter coverage. | A permitted organization search source covering those filters and pagination. Exact vanity-name lookup provides a narrower scope. |
| 05-profile-batch | Member URL, username or permitted Person ID | PARTIAL | Live profile history, extended fields, and per-member batch completeness. | Approved member profile read access, consent and verified URL-to-Person-ID resolution for each requested member. |
| 06-profile-full-sections | Multiple member identifiers and optional locale | UNKNOWN | Full experience and education, skills, recommendations, languages, and upstream localized fields. | Consented full-section member access, or approved portability access for eligible members with suitable field and export permissions. |
| 07-company-employees | Company identifier and job title or result limit | UNKNOWN | Live employee enumeration, role filters over a real roster, and coverage of current affiliations. | Authorized person-level employee roster data with verified employment and permission to retain and export it. |
| 08-company-posts-batch | Company identifiers with single or batch paging and limits | UNKNOWN | Real post retrieval, upstream continuation, media availability, and per-company batch limits. | Approved Community Management app, appropriate page role and organization social-read permission for each organization. |
| 09-profile-posts | Profile identifiers with per-profile limits and supported pagination | PARTIAL | Real member post retrieval, upstream cursors and multi-member collection scope. | Restricted authenticated member-feed read approval, consent, and a verified mapping from profile selector to authorized Person URN. |
| 10-mass-profile-posts | Profile identifiers with per-profile limits and supported pagination | PARTIAL | Real member post retrieval, upstream cursors and multi-member collection scope. | Restricted authenticated member-feed read approval, consent, and a verified mapping from profile selector to authorized Person URN. |
| 11-posts-search | Keyword, date, author, company and industry filters | UNKNOWN | Network-wide discovery, rank behavior, and upstream filters and pagination. | A permitted searchable LinkedIn post index with the requested scope, fields and export rights. |
| 12-company-posts | Company identifiers with single or batch paging and limits | UNKNOWN | Real post retrieval, upstream continuation, media availability, and per-company batch limits. | Approved Community Management app, appropriate page role and organization social-read permission for each organization. |
| 13-post-detail | Post URLs, numeric IDs or supported URNs | PARTIAL | Live post content, full media or reshare metadata, and missing-post behavior. | Approved post-read access within the granted member or organization scope and verified public URL-to-post-URN resolution. |
| 14-jobs-search | Keywords, company, location, workplace, date and application filters | PARTIAL | Actual LinkedIn job discovery, ranking, pagination and application filter accuracy. | A permitted LinkedIn jobs search source covering job IDs, filters and downstream use. Job Posting API approval alone does not establish this access. |
| 15-job-detail | LinkedIn job URLs or IDs in a batch | PARTIAL | Live LinkedIn job details, Easy Apply, views and application statistics. | A permitted read source that resolves LinkedIn listing IDs and covers display and export of job details. |
| 16-profile-reactions | Member URL, username or ID with a per-member limit | UNKNOWN | Member-wide reaction discovery and genuine pagination tokens. | Consented member activity access that enumerates reactions across the approved post scope. |
| 17-post-reactions | Post URLs or IDs, reaction type, page and limit | PARTIAL | Actual reaction pagination, reactor completeness and live error behavior. | Approved social-feed read permission for the post, its routable URN, and permission to export reactor fields. |
| 18-profile-comments | Profile URLs or usernames with a per-member limit | PARTIAL | Member-wide comment discovery and upstream comment metadata and cursor. | Consented author-level access to comment activity across the approved scope, including parent post identity. |
| 19-post-engagements | Post URLs or IDs, sort order, page and limit | PARTIAL | Live reply traversal, ranking, page boundaries and participant fields. | Approved social-feed read access to the post, comments and replies. Participant fields need permitted downstream use. |
| 20-post-reshares | Post URLs or IDs, page and limit | UNKNOWN | Live reverse reshare lookup, reposter metadata and upstream pagination. | A permitted source that can enumerate reshares by original post across the required scope. |

[Reference index](../API%20MESTRO/reference-index.json) · [Normalized contracts](normalized-actor-contracts.json) · [Gap matrix](actor-reference-gap-matrix.json) · [Release manifest](../release-manifest.json) · [Selector responses](../test-results/linkedin-scope/source-gate.json) · [Export validation](../test-results/linkedin-scope/exports/export-validation.json)
