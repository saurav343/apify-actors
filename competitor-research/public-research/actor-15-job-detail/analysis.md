# 15. Job details

P3.7 · Apify Actor `39xxtfNEwIEQ1hRiM` · public build `0.1.48` · 2026-12-10

## Published functionality

Batch of 1–100 LinkedIn job IDs. The schema describes IDs found in URLs. Compensation is conditional.

Required fields in the input schema: `job_id`.

Optional fields in the input schema: none.

- Pagination and limits. None exposed
- Bulk input. Array up to 100
- Output clues. README JSON illustrates job_info plus company and employment fields.
- Output evidence. README JSON illustration. Formal result-row types and actual error and null behavior require an approved run.
- Billing. \$0.005 per published billable dataset-item event for the listed tiers. Per-result cost needs measured charges and counts.

[README](README.md) · [Input schema](input-schema.json) · [Output evidence](output-schema.json) · [OpenAPI](openapi.json) · [Pricing](pricing.json) · [Store](https://apify.com/apimaestro/linkedin-job-detail)

## Public feedback

Apify shows 5.0/5 from 4 ratings. Sampled written reviews report expected details and positive support experiences. [Reviews](https://apify.com/apimaestro/linkedin-job-detail/reviews)

The Issues tab shows 7 total and 0 open. Reports mention success without output, intermittent gaps and rich-text description requests. [Issue sources](public-feedback.json)

## Implementation feasibility

Use first-party ATS detail endpoints with the employer’s permission and a first-party mapping to LinkedIn IDs when available.

Proposed independent design. Job detail and cross-source ID mapping.

Apify reports the source files as hidden. A verified official repository or commercial reuse license was not found. The generated OpenAPI documents Actor invocation. [Source investigation](../master-report.md#source-code-availability)

## Acceptance and benchmark evidence

- Verify title, employer, description, location and any salary against employer records. Differentiate withdrawn or expired jobs.
- Probe 15-B. Check empty job-ID array validation.
- Planned Tier 2 cap for 15-A is $0.02 and for 15-B is $0.01.
- Actual output completeness, independent accuracy, performance, resource usage and charges are pending the approved run.

[Input templates and invalid-input probe](benchmark-input-templates.json)
