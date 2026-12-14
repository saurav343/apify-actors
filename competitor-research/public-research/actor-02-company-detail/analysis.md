# 02. Company details

P1.2 · Apify Actor `ipHw77V2NMJPy8sbS` · public build `0.1.53` · 2026-12-10

## Published functionality

Company profile details including industry, headcount, locations and optional funding. Identifier array accepts company slug or URL and has a published maximum of 1,000.

Required fields in the input schema: `identifier`.

Optional fields in the input schema: none.

- Pagination and limits. None exposed
- Bulk input. Array up to 1,000
- Output clues. README preview contains basic_info and additional company metadata.
- Output evidence. README output preview. Formal result-row types and actual error and null behavior require an approved run.
- Billing. \$0.005 per published billable dataset-item event for the listed tiers. Per-result cost needs measured charges and counts.

[README](README.md) · [Input schema](input-schema.json) · [Output evidence](output-schema.json) · [OpenAPI](openapi.json) · [Pricing](pricing.json) · [Store](https://apify.com/apimaestro/linkedin-company-detail)

## Public feedback

Apify shows 3.0/5 from 23 ratings. Reviews praise speed and standard company fields. Similar review text appears more than once. [Reviews](https://apify.com/apimaestro/linkedin-company-detail/reviews)

The Issues tab shows 26 total and 0 open. Reports include valid links returning blank datasets and school coverage gaps. [Issue sources](public-feedback.json)

## Implementation feasibility

Approved Organization Lookup and first-party company pages or exports can supply a subset. Funding, staffing estimates and exact LinkedIn descriptors may need independently licensed records.

Proposed independent design. Organization lookup and company-field normalization.

Apify reports the source files as hidden. A verified official repository or commercial reuse license was not found. The generated OpenAPI documents Actor invocation. [Source investigation](../master-report.md#source-code-availability)

## Acceptance and benchmark evidence

- Match each result to its requested company and compare basic fields to the authorized company record. Label missing and optional values.
- Probe 02-B. Check handling of an empty identifier array and distinguish API rejection from an accepted run.
- Planned Tier 2 cap for 02-A is $0.02 and for 02-B is $0.01.
- Actual output completeness, independent accuracy, performance, resource usage and charges are pending the approved run.

[Input templates and invalid-input probe](benchmark-input-templates.json)
