# 10. Batch profile posts

P3.2 · Apify Actor `r4oNX7IHlW4RQAjKP` · public build `0.1.59` · 2026-12-10

## Published functionality

Batch of 1–1,000 profiles with limit 1–100 per profile or total_posts 1–10,000 per profile. total_posts overrides limit per the schema description.

Required fields in the input schema: `usernames`.

Optional fields in the input schema: `limit`, `total_posts`.

- Pagination and limits. Automatic per-profile pagination by total_posts. No caller page field.
- Bulk input. Array up to 1,000
- Output clues. README shows profile-attributed posts and a pagination-token example.
- Output evidence. README JSON illustration. Formal result-row types and actual error and null behavior require an approved run.
- Billing. \$0.005 per published billable dataset-item event for the listed tiers. Per-result cost needs measured charges and counts.

[README](README.md) · [Input schema](input-schema.json) · [Output evidence](output-schema.json) · [OpenAPI](openapi.json) · [Pricing](pricing.json) · [Store](https://apify.com/apimaestro/linkedin-batch-profile-posts-scraper)

## Public feedback

Apify shows 5.0/5 from 13 ratings. Reviews praise speed and cost. One review describes unexpectedly high spend on unintended profiles. [Reviews](https://apify.com/apimaestro/linkedin-batch-profile-posts-scraper/reviews)

The Issues tab shows 9 total and 0 open. Reports concern repeated default-profile results, result caps and absent post-type filtering. [Issue sources](public-feedback.json)

## Implementation feasibility

Same permitted sources as profile posts, with individual consent or applicable approved scope for each target.

Proposed independent design. Per-member post feed with isolated pagination state.

Apify reports the source files as hidden. A verified official repository or commercial reuse license was not found. The generated OpenAPI documents Actor invocation. [Source investigation](../master-report.md#source-code-availability)

## Acceptance and benchmark evidence

- Measure per-profile cap, identifier isolation, duplicate suppression, and linkage to each consenting profile.
- Probe 10-B. Check automatic pagination and total_posts precedence using two approved posts from one consenting profile.
- Planned Tier 2 cap for 10-A is $0.02 and for 10-B is $0.02.
- Actual output completeness, independent accuracy, performance, resource usage and charges are pending the approved run.

[Input templates and invalid-input probe](benchmark-input-templates.json)
