# API Maestro competitor research

**Snapshot date** 10 December 2026  
**Benchmark status** Awaiting budget approval and authorized inputs  
**New spend for this phase** $0.00

The tracking sheet's Actors tab and API Maestro's public Apify Store listing contain the same 20 Actors. Folder numbers follow the sheet. Each folder contains the complete build README, public metadata, the build input schema, the build-specific OpenAPI document, known output evidence, pricing and analysis. [Tracking sheet](https://docs.google.com/spreadsheets/d/179NxEa2KUcsi0ZDlnUK9qgbPOtp_55LIruI22zrJ55s/edit#gid=702972999) · [API Maestro Store profile](https://apify.com/apimaestro) · [Store API listing](https://api.apify.com/v2/store?search=apimaestro&limit=100)

## Findings

- **Inputs and invocation.** All 20 input schemas and OpenAPI specifications were available. They establish the published input contract and how to invoke each build. No formal dataset row schema was found in any public build definition or OpenAPI response. Several READMEs illustrate result shapes, and the per-Actor output evidence file records what is available. [Apify OpenAPI build reference](https://docs.apify.com/api/v2/actor-build-openapi-json-get)
- **Pricing.** All 20 use a single published pay-per-event dataset-item event. Eighteen list $0.005 per event, and Actors 06 and 07 list $0.010. The listing for Actor 06 and its numeric rate agree at $10 per 1,000, while the event-description text still says $5 per 1,000. The plan prices Actor 06 at the current numeric rate. All 20 Store pricing pages displayed platform costs as included. [Actor 06 pricing](https://apify.com/apimaestro/linkedin-profile-full-sections-scraper/pricing) · [Actor 07 pricing](https://apify.com/apimaestro/linkedin-company-employees-scraper-no-cookies/pricing) · [Apify pay-per-event billing](https://docs.apify.com/actors/monetize/pay-per-event)
- **Public feedback.** The research captured ratings and counts, sampled the initial visible written reviews, and sampled issue listings with links to relevant reports. The open lists showed one issue each for employee title filtering, company post co-author fields, and job-search failures. These are public reports. Their effect on the selected benchmark builds remains unmeasured. [Employee OR filter report](https://apify.com/apimaestro/linkedin-company-employees-scraper-no-cookies/issues/multiword-jobtitle-o-B3uMTKxAOpHRQu7mD) · [Company co-author request](https://apify.com/apimaestro/linkedin-company-posts/issues/return-coauthors-on-3WY3RudAPx9Ry1agl) · [Job-search issue](https://apify.com/apimaestro/linkedin-jobs-scraper-api/issues/li-changes-causing-a-0ItkZUwmjosxUJg8Y)
- **Data access.** Consented exports, authorized organization APIs and employer-owned ATS data offer scoped starting points. Permitted live sources for general LinkedIn people, employee and content discovery are unestablished. Evidence from a competitor run can define behavior and accuracy targets. Each independent implementation still needs a permitted source that supports its scope. [Data source feasibility](data-source-feasibility.md)
- **Run evidence.** A historical Actor 01 run succeeded with one billable result at $0.005, with email enabled. The authenticated API confirmed the run ID, build, runtime and charge. The existing redacted result shows six output sections. Independent field accuracy and authorization provenance remain unverified for that sample. All fresh cases await approval, including an email-off Actor 01 case. [Actor 01 historical run](actor-01-profile-detail/historical-run.json) · [Benchmark ledger](benchmark-results.csv)

## Source code availability

Apify's public Actor metadata reports `isSourceCodeHidden: true` and `SOURCE_FILES` for all 20. Public Store material reviewed did not identify a linked implementation repository. A same-name GitHub account has no public repositories. Its affiliation with API Maestro could not be verified, and public searches did not identify any verified official implementation repository. No reuse license or commercial source-code reuse permission could be established for these Actors. The Python snippet in the Store's API section is a client example for calling the Actor. [Apify source visibility documentation](https://docs.apify.com/actors/publishing/publish) · [Same-name GitHub profile](https://github.com/apimaestro) · [GitHub public repository listing](https://api.github.com/users/apimaestro/repos?per_page=100) · [Actor 01 Python API example](https://apify.com/apimaestro/linkedin-profile-detail/api/python)

The Actor directories and reports in this research folder form the approval package. The parent directory also contains an independent research pass and its draft estimates. Use this package’s fixtures, caps, and ledger together.

## Actor catalog

| # | Actor research | Apify Actor ID | Public build | USD/event | Rating (count) | Issues open / total |
|---|---|---|---|---:|---:|---:|
| 01 | [Profile details](actor-01-profile-detail/analysis.md) | `VhxlqQXRwhW8H5hNV` | 0.1.59 | $0.005 | 4.1 (62) | 0 / 62 |
| 02 | [Company details](actor-02-company-detail/analysis.md) | `ipHw77V2NMJPy8sbS` | 0.1.53 | $0.005 | 3.0 (23) | 0 / 26 |
| 03 | [Profile search](actor-03-profile-search-scraper/analysis.md) | `pIyH7237rHZBxoO7q` | 0.0.38 | $0.005 | 4.9 (4) | 0 / 10 |
| 04 | [Company search](actor-04-companies-search-scraper/analysis.md) | `QwLfX9hYQXhA84LY3` | 0.1.14 | $0.005 | 5.0 (6) | 0 / 9 |
| 05 | [Batch profile details](actor-05-profile-batch-scraper-no-cookies-required/analysis.md) | `GOvL4O4RwFqsdIqXF` | 0.1.138 | $0.005 | 4.4 (15) | 0 / 21 |
| 06 | [Full profile sections](actor-06-profile-full-sections-scraper/analysis.md) | `5fajYOBUfeb6fgKlB` | 0.1.127 | $0.01 | 5.0 (8) | 0 / 49 |
| 07 | [Company employees](actor-07-company-employees-scraper-no-cookies/analysis.md) | `cIdqlEvw6afc1do1p` | 0.1.57 | $0.01 | 2.9 (18) | 1 / 34 |
| 08 | [Batch company posts](actor-08-company-posts-batch-scraper-no-cookies/analysis.md) | `eUv8d0ndjClMLtT1B` | 0.1.28 | $0.005 | 5.0 (1) | 0 / 3 |
| 09 | [Profile posts](actor-09-profile-posts/analysis.md) | `LQQIXN9Othf8f7R5n` | 0.1.65 | $0.005 | 4.8 (65) | 0 / 67 |
| 10 | [Batch profile posts](actor-10-batch-profile-posts-scraper/analysis.md) | `r4oNX7IHlW4RQAjKP` | 0.1.59 | $0.005 | 5.0 (13) | 0 / 9 |
| 11 | [Post search](actor-11-posts-search-scraper-no-cookies/analysis.md) | `5QnEH5N71IK2mFLrP` | 0.1.47 | $0.005 | 4.7 (36) | 0 / 40 |
| 12 | [Company posts](actor-12-company-posts/analysis.md) | `mrThmKLmkxJPehxCg` | 0.1.56 | $0.005 | 4.3 (18) | 1 / 40 |
| 13 | [Post details](actor-13-post-detail/analysis.md) | `d0DhjXPjkkwm4W5xK` | 0.1.19 | $0.005 | 5.0 (3) | 0 / 5 |
| 14 | [Job search](actor-14-jobs-scraper-api/analysis.md) | `KE649tixwpoRnZtJJ` | 0.1.84 | $0.005 | 3.7 (8) | 1 / 17 |
| 15 | [Job details](actor-15-job-detail/analysis.md) | `39xxtfNEwIEQ1hRiM` | 0.1.48 | $0.005 | 5.0 (4) | 0 / 7 |
| 16 | [Profile reactions](actor-16-profile-reactions/analysis.md) | `FNhKFjeL8hWQtMeZI` | 0.1.36 | $0.005 | 5.0 (6) | 0 / 12 |
| 17 | [Post reactions](actor-17-post-reactions/analysis.md) | `J9UfswnR3Kae4O6vm` | 0.1.28 | $0.005 | 5.0 (4) | 0 / 7 |
| 18 | [Profile comments](actor-18-profile-comments/analysis.md) | `7TNcROe1C2CQDO3wl` | 0.1.39 | $0.005 | 5.0 (6) | 0 / 17 |
| 19 | [Post comments and engagements](actor-19-post-comments-replies-engagements-scraper-no-cookies/analysis.md) | `2XnpwxfhSW1fAWElp` | 0.1.53 | $0.005 | 5.0 (7) | 0 / 21 |
| 20 | [Post reshares](actor-20-post-reshares/analysis.md) | `WTiV7eppiChuBc8Xq` | 0.1.26 | $0.005 | 5.0 (1) | 0 / 4 |

## Tier 2 execution status

Actor 01 is carried forward as historical evidence. The remaining 19 Actors have 38 planned cases. The estimate is $0.285, with a $0.63 sum of proposed run caps and an overall $1.00 budget limit. Eligible submissions await authorized fixtures. [Tier 2 plan](benchmark-plan.md) · [Expenditure report](expenditure-report.md)

The saved Store snapshot confirms that Actors 07, 02 and 14 had the lowest ratings in the 20-Actor catalog. The respective ratings were 2.92, 2.96 and 3.73, from 18, 23 and 8 ratings. Public feedback provides test leads for employee title filters and coverage, empty company details, and job-search results and pagination. [07 employee research](actor-07-company-employees-scraper-no-cookies/analysis.md) · [02 company research](actor-02-company-detail/analysis.md) · [14 jobs research](actor-14-jobs-scraper-api/analysis.md)

## Research files

- [Actor catalog JSON](actor-catalog.json) for Store URLs, IDs, build identifiers and prices
- [Benchmark plan](benchmark-plan.md) for case inputs, estimates and budget controls
- [Benchmark results CSV](benchmark-results.csv) for evidence and charges
- [Feature parity matrix](feature-parity-matrix.md) for testable functional targets
- [Data source feasibility](data-source-feasibility.md) for allowed access routes and gaps
- [Reusable architecture](reusable-architecture.md) for proposed shared components and their dependencies
- [Expenditure report](expenditure-report.md) for historical and fresh benchmark spending
- [Development roadmap](development-roadmap.md) for decisions after benchmarking
