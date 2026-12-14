# 05. Batch profile details

P2.1 · Apify Actor `GOvL4O4RwFqsdIqXF` · public build `0.1.138` · 2026-12-10

## Published functionality

Username and member profile URL array, 1–1,000 in the input schema. The README also uses confusing wording about a 100-profile example. Optional email.

Required fields in the input schema: `usernames`.

Optional fields in the input schema: `includeEmail`.

- Pagination and limits. None exposed
- Bulk input. Array up to 1,000
- Output clues. README describes structured profile data and batch tracking. Field and failure granularity remain unknown.
- Output evidence. README output descriptions. Formal result-row types and actual error and null behavior require an approved run.
- Billing. \$0.005 per published billable dataset-item event for the listed tiers. Per-result cost needs measured charges and counts.

[README](README.md) · [Input schema](input-schema.json) · [Output evidence](output-schema.json) · [OpenAPI](openapi.json) · [Pricing](pricing.json) · [Store](https://apify.com/apimaestro/linkedin-profile-batch-scraper-no-cookies-required)

## Public feedback

Apify shows 4.4/5 from 15 ratings. The sampled written reviews are mostly positive about ease of use and batch speed. [Reviews](https://apify.com/apimaestro/linkedin-profile-batch-scraper-no-cookies-required/reviews)

The Issues tab shows 21 total and 0 open. Issues mention a historical free-tier limit, incomplete experience and inconsistent exact-ID retrieval. [Issue sources](public-feedback.json)

## Implementation feasibility

Aggregate member-provided exports or legitimately scoped member data. An independently authorized input corpus is required.

Proposed independent design. Bounded batch pipeline with per-member status.

Apify reports the source files as hidden. A verified official repository or commercial reuse license was not found. The generated OpenAPI documents Actor invocation. [Source investigation](../master-report.md#source-code-availability)

## Acceptance and benchmark evidence

- Check mixed identifier forms, stable attribution, duplicates, and one-row-vs-wrapper output. Keep email disabled.
- Probe 05-B. Check empty batch validation without enabling email.
- Planned Tier 2 cap for 05-A is $0.02 and for 05-B is $0.01.
- Actual output completeness, independent accuracy, performance, resource usage and charges are pending the approved run.

[Input templates and invalid-input probe](benchmark-input-templates.json)
