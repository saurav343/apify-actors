# 01. Profile details

P1.1 · Apify Actor `VhxlqQXRwhW8H5hNV` · public build `0.1.59` · 2026-12-10

## Published functionality

Full profile details by username, profile URL or URN. Optional email. The public sample URL uses a company path, while the documented identifier is a member profile.

Required fields in the input schema: `username`.

Optional fields in the input schema: `includeEmail`.

- Pagination and limits. None exposed
- Bulk input. Single identifier
- Output clues. A redacted historical result contains basic_info, experience, education, projects, certifications and languages.
- Output evidence. The earlier run metadata and redacted output have an evidence link below. Formal result-row types and fresh email-off behavior remain open.. Formal result-row types and actual error and null behavior require an approved run.
- Billing. \$0.005 per published billable dataset-item event for the listed tiers. Per-result cost needs measured charges and counts.

[README](README.md) · [Input schema](input-schema.json) · [Output evidence](output-schema.json) · [OpenAPI](openapi.json) · [Pricing](pricing.json) · [Store](https://apify.com/apimaestro/linkedin-profile-detail)

## Public feedback

Apify shows 4.1/5 from 62 ratings. Reviews mention incomplete profiles and occasional gaps. Some sampled reviews discuss posts, outside this Actor’s documented job. [Reviews](https://apify.com/apimaestro/linkedin-profile-detail/reviews)

The Issues tab shows 62 total and 0 open. Historical reports mention a free-tier profile cap, missing company domain, and failed lookups. [Issue sources](public-feedback.json)

## Implementation feasibility

OIDC supports lightweight identity for the consenting member. Use the member-provided profile export for broader coverage and keep contact fields opt-in.

Proposed independent design. Profile export adapter and member-identifier normalization.

Apify reports the source files as hidden. A verified official repository or commercial reuse license was not found. The generated OpenAPI documents Actor invocation. [Source investigation](../master-report.md#source-code-availability)

## Acceptance and benchmark evidence

- Verify a full authorized reference profile, section presence, nested field types, and disabling email.
- The current milestone uses the historical result as its Actor 01 reference.
- Actual output completeness, independent accuracy, performance, resource usage and charges are pending the approved run.
- Historical charge confirmed at $0.005 for one billable dataset item.

[Input templates and invalid-input probe](benchmark-input-templates.json)

## Historical run

Apify confirmed run `Y6hzd89MsikEKb7Ii` on build `0.1.59`, with one dataset-item event and a $0.005 charge. The duration metric was 3.475 seconds, allocated memory was 128 MB and measured peak memory was 46.23 MB. One redacted result contained 28 basic_info keys. The earlier input had email enabled. An email-off comparison and invalid-ID probe are outside the current Tier 2 schedule. [Run metadata and local evidence paths](historical-run.json)

[Recursive observed row schema](observed-output-schema.json) · [Actor 01 acceptance tests](../../../actor-01/evidence/acceptance-tests.md) · [Historical performance report](../../../actor-01/evidence/performance-report.md) · [Historical cost report](../../../actor-01/evidence/cost-report.md)
