# 07. Company employees

P2.3 · Apify Actor `cIdqlEvw6afc1do1p` · public build `0.1.57` · 2026-12-10

## Published functionality

Company identifier plus result cap and job-title filter supporting Boolean operators, quoted phrases, and exclusions. Default cap 100, schema minimum one and no upper bound.

Required fields in the input schema: `identifier`.

Optional fields in the input schema: `max_employees`, `job_title`.

- Pagination and limits. README advertises pagination with no caller page input
- Bulk input. Single company in the schema
- Output clues. README says rows contain employee profile references and role details.
- Output evidence. README output descriptions. Formal result-row types and actual error and null behavior require an approved run.
- Billing. \$0.01 per published billable dataset-item event for the listed tiers. Per-result cost needs measured charges and counts.

[README](README.md) · [Input schema](input-schema.json) · [Output evidence](output-schema.json) · [OpenAPI](openapi.json) · [Pricing](pricing.json) · [Store](https://apify.com/apimaestro/linkedin-company-employees-scraper-no-cookies)

## Public feedback

Apify shows 2.9/5 from 18 ratings. Reviewers report mixed results, including undercounting and charges on empty responses. [Reviews](https://apify.com/apimaestro/linkedin-company-employees-scraper-no-cookies/reviews)

The Issues tab shows 34 total and 1 open. Open report concerns a multiword OR title filter yielding no matches. Other reports cite short results. [Issue sources](public-feedback.json)

## Implementation feasibility

Use an approved organizational roster with employee consent and applicable data rights, or explicit opt-in registrations. No public LinkedIn roster API established for the requested scope.

Proposed independent design. Roster index with Boolean title filter and stable employee IDs.

Apify reports the source files as hidden. A verified official repository or commercial reuse license was not found. The generated OpenAPI documents Actor invocation. [Source investigation](../master-report.md#source-code-availability)

## Acceptance and benchmark evidence

- Use a controlled company and compare current employment, exact titles and any Boolean filter behavior against its consented roster.
- Probe 07-B. Use titles expected to identify only approved participants. Confirm both predicates locally first. One returned row is enough for a smoke check.
- Planned Tier 2 cap for 07-A is $0.03 and for 07-B is $0.02.
- Actual output completeness, independent accuracy, performance, resource usage and charges are pending the approved run.

[Input templates and invalid-input probe](benchmark-input-templates.json)
