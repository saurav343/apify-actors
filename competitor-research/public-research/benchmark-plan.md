# Tier 2 competitor benchmark plan

**Scope** Actors 02–20, with one Stage A and one Stage B case per Actor. Actor 01 contributes its confirmed historical result, with email enabled, on build 0.1.59. Fresh requests require authorized inputs. [Actor catalog](actor-catalog.json) · [Original cost estimates with updated caps](../cost-estimate.json) · [Historical Actor 01 run](actor-01-profile-detail/historical-run.json)

## Budget and run caps

| Stage | Case attempts | Estimated event charges | Total per-run caps |
|---|---:|---:|---:|
| A, bounded positive cases | 19 | $0.210 | $0.40 |
| B, focused follow-ups or validation | 19 | $0.075 | $0.23 |
| **Tier 2 total** | **38** | **$0.285** | **$0.63** |

The user approved **$1.00** for fresh Tier 2 benchmarking on 10 December 2026. The profile field in that approval still contains placeholder text. Profile cases are pending an actual LinkedIn profile URL covered by the user’s authorization. At $0.05 per run, 38 runs would allow $1.90 in charges. The revised schedule reserves $0.01–$0.03 per case and leaves $0.37 between the sum of caps and the overall limit. The source estimate’s $0.325 is a modeled higher event count. The $0.63 figure is the sum of planned run caps. [Expenditure report](expenditure-report.md) · [Apify pay-per-event billing](https://docs.apify.com/actors/monetize/pay-per-event)

| Actor | Stage A estimate | Stage A cap | Stage B estimate | Stage B cap |
|---|---:|---:|---:|---:|
| 02 [Company Detail Scraper for LinkedIn (No Cookies)](actor-02-company-detail/benchmark-input-templates.json) | $0.010 | $0.02 | $0.000 | $0.01 |
| 03 [Profile Search Scraper for LinkedIn + EMAIL (No Cookies)](actor-03-profile-search-scraper/benchmark-input-templates.json) | $0.010 | $0.02 | $0.005 | $0.01 |
| 04 [Companies Search Scraper for LinkedIn / No Cookies](actor-04-companies-search-scraper/benchmark-input-templates.json) | $0.010 | $0.02 | $0.005 | $0.01 |
| 05 [Profile Details Batch Scraper for LinkedIn + EMAIL (No Cookies)](actor-05-profile-batch-scraper-no-cookies-required/benchmark-input-templates.json) | $0.010 | $0.02 | $0.000 | $0.01 |
| 06 [Profile Full Sections Scraper for LinkedIn + EMAIL / No Cookies](actor-06-profile-full-sections-scraper/benchmark-input-templates.json) | $0.020 | $0.03 | $0.010 | $0.02 |
| 07 [Company Employees Scraper for LinkedIn / No Cookies](actor-07-company-employees-scraper-no-cookies/benchmark-input-templates.json) | $0.020 | $0.03 | $0.010 | $0.02 |
| 08 [Company Posts Batch Scraper for LinkedIn / No Cookies](actor-08-company-posts-batch-scraper-no-cookies/benchmark-input-templates.json) | $0.010 | $0.02 | $0.000 | $0.02 |
| 09 [Profile Posts Scraper for LinkedIn [No Cookies]](actor-09-profile-posts/benchmark-input-templates.json) | $0.010 | $0.02 | $0.005 | $0.01 |
| 10 [Mass Profile Posts Scraper for LinkedIn / No Cookies](actor-10-batch-profile-posts-scraper/benchmark-input-templates.json) | $0.010 | $0.02 | $0.010 | $0.02 |
| 11 [Posts Search Scraper for LinkedIn / No Cookies](actor-11-posts-search-scraper-no-cookies/benchmark-input-templates.json) | $0.010 | $0.02 | $0.005 | $0.01 |
| 12 [Company Posts Scraper for LinkedIn – No Cookies](actor-12-company-posts/benchmark-input-templates.json) | $0.010 | $0.02 | $0.005 | $0.01 |
| 13 [Post Data Scraper for LinkedIn / No Cookies](actor-13-post-detail/benchmark-input-templates.json) | $0.010 | $0.02 | $0.000 | $0.01 |
| 14 [Jobs Scraper for LinkedIn - No Cookies](actor-14-jobs-scraper-api/benchmark-input-templates.json) | $0.010 | $0.02 | $0.005 | $0.01 |
| 15 [Job Details Scraper for LinkedIn (No Cookies)](actor-15-job-detail/benchmark-input-templates.json) | $0.010 | $0.02 | $0.000 | $0.01 |
| 16 [Profile Reactions Scraper for LinkedIn [No Cookies]](actor-16-profile-reactions/benchmark-input-templates.json) | $0.010 | $0.02 | $0.000 | $0.01 |
| 17 [Post Reactions Scraper for LinkedIn](actor-17-post-reactions/benchmark-input-templates.json) | $0.010 | $0.02 | $0.005 | $0.01 |
| 18 [Profile Comments Scraper for LinkedIn [No Cookies]](actor-18-profile-comments/benchmark-input-templates.json) | $0.010 | $0.02 | $0.000 | $0.01 |
| 19 [Post Comments & Engagements Scraper for LinkedIn / No Cookies](actor-19-post-comments-replies-engagements-scraper-no-cookies/benchmark-input-templates.json) | $0.010 | $0.02 | $0.005 | $0.01 |
| 20 [Post Reshares/Reposts Scraper for LinkedIn / No Cookies](actor-20-post-reshares/benchmark-input-templates.json) | $0.010 | $0.02 | $0.005 | $0.01 |

Before each submission, reconcile existing Tier 2 runs and require this calculation to pass.

```text
settled Tier 2 charges + outstanding reservations + next run cap <= $1.00
```

1. Use one submitting process at a time. Persist the new case’s cap in `reserved_usd` and set `billing_state` to `RESERVED` in the [canonical ledger](benchmark-results.csv) before submitting. Keep money as decimal USD, using the precision returned by Apify when settling actual charges.
2. Submit with the exact case cap as `maxTotalChargeUsd`. Record the returned run ID, effective cap and `IN_FLIGHT` state. Use explicit Actor result limits and a 120-second Actor timeout for these small probes. Compare current account billing, price and build with the plan before the first eligible run. [Run Actor API](https://docs.apify.com/api/v2/actors-runs-post)
3. A confirmed pre-run rejection can be reconciled at zero. A timeout or ambiguous submission keeps the full reservation as `SUBMISSION_UNKNOWN`. A terminal run with unsettled billing keeps its full reservation as `CHARGE_PENDING`. Reconcile these states before further submissions and leave failed paid runs as evidence. 
4. When charges are authoritative, write the event charges and other billed platform costs into `actual_total_usd`, clear the reservation, and mark `RECONCILED`. Unknown or delayed charges retain their reservation. A cap rejection, pricing change or unexpected billing requires review before proceeding. The historical charge is excluded from the fresh budget.

## Fixture intake and stage order

Fill whichever fields are available in the [fixture template](benchmark-fixtures.template.json), or share authorized identifiers or a local fixture file. One fixture can unlock multiple cases. Leave unavailable cases pending. Stage A requests up to two eligible results when the approved fixture supports them. If only one target is approved, use the documented one-target fallback. Keep the historical Actor 01 sample for its observed field structure and actual spend.

| Fixture | Information needed |
|---|---|
| Member profiles | Owned or explicitly consented profile URL(s). For Actor 03 provide the precise name, location and current title. For Actor 06 include the locale if relevant. Activity cases need controlled posts and interactions within the approved scope. |
| Company and roster | Authorized Page URL(s). Include the company ID for company-scoped searches when known. Actor 04 needs an approved keyword and location filter. Actor 07 needs the exact title and scope of employees who consented. |
| Posts and engagement | Controlled post URL(s) or numeric IDs and, for Actor 11, the exact approved search phrase. Provide controlled posts with approved commenters, reactors or resharers for engagement lookups. |
| Job listings | Employer-authorized posting URL(s) or numeric IDs and a first-party reference for comparison. Actor 14 also needs a narrow employer-scoped query and location. |

Run all eligible Stage A cases before reviewing their outputs and moving to eligible Stage B. Cases with missing fixtures remain pending while unrelated eligible cases continue. Actor 09-B needs a usable token from 09-A. Capture page overlap as an observation when page widths differ. Validate structural negative probes with the official input validator. Record confirmed rejection and zero charge if no run was started. Keep email flags false for every case in this plan.

## Evidence and acceptance

After each case, save the redacted actual input, output or rejection, run metadata and logs to its Actor folder. Record run ID, dataset ID, build, status, recorded duration, allocated and peak memory, and actual event and platform charges. Capture runtime and dependency versions reported by the Actor, plus Apify network receive/transmit counters when exposed. Blank fields indicate unavailable telemetry. Save a recursive observed output schema with field presence, types, nulls, array cardinality and nesting. When independently checking accuracy, record the relevant source, timestamp and matching fields. Measure pagination, batch attribution, filters and errors only where the approved case exercises them.

The [parity matrix](feature-parity-matrix.md) and per-Actor analysis are specifications in progress. One successful run establishes observed behavior for that sample. `VERIFIED` requires independently checked live evidence under the [engineering standards](../../ENGINEERING_STANDARDS.md).
