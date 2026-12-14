# 16. Profile reactions

P4.1 · Apify Actor `FNhKFjeL8hWQtMeZI` · public build `0.1.36` · 2026-12-10

## Published functionality

Array 1–1,000 usernames/URLs when present. limit 1–3,000 per profile in the schema. The README also says maximum 100 in its Result Limits subsection.

Required fields in the input schema: none declared.

Optional fields in the input schema: `usernames`, `limit`.

- Pagination and limits. Per-profile cap drives collection. No caller page field.
- Bulk input. Array up to 1,000
- Output clues. README gives a partial reactions-array illustration and mentions a pagination token.
- Output evidence. Partial README illustration. Formal result-row types and actual error and null behavior require an approved run.
- Billing. \$0.005 per published billable dataset-item event for the listed tiers. Per-result cost needs measured charges and counts.

[README](README.md) · [Input schema](input-schema.json) · [Output evidence](output-schema.json) · [OpenAPI](openapi.json) · [Pricing](pricing.json) · [Store](https://apify.com/apimaestro/linkedin-profile-reactions)

## Public feedback

Apify shows 5.0/5 from 6 ratings. Written feedback praises results while one review describes the output as expensive. [Reviews](https://apify.com/apimaestro/linkedin-profile-reactions/reviews)

The Issues tab shows 12 total and 0 open. Public reports flag billing at low limits, upstream failures and a request for date filters. [Issue sources](public-feedback.json)

## Implementation feasibility

Use the consenting member’s export or scoped portability where available. Associated third-party content needs its own authorization before use.

Proposed independent design. Filter member-owned reactions by authorized post IDs and normalize event types.

Apify reports the source files as hidden. A verified official repository or commercial reuse license was not found. The generated OpenAPI documents Actor invocation. [Source investigation](../master-report.md#source-code-availability)

## Acceptance and benchmark evidence

- Confirm reacting profile and allowed destination post, and compare event charges to both dataset rows and nested reactions.
- Probe 16-B. Check schema validation of a zero limit on a consenting profile.
- Planned Tier 2 cap for 16-A is $0.02 and for 16-B is $0.01.
- Actual output completeness, independent accuracy, performance, resource usage and charges are pending the approved run.

[Input templates and invalid-input probe](benchmark-input-templates.json)
