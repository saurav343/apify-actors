# 09. Profile posts

P3.1 · Apify Actor `LQQIXN9Othf8f7R5n` · public build `0.1.65` · 2026-12-10

## Published functionality

Single profile identifier. Manual page and prior token, or automatic total_posts up to 10,000. Automatic mode overrides manual settings.

Required fields in the input schema: `username`.

Optional fields in the input schema: `page_number`, `pagination_token`, `limit`, `total_posts`.

- Pagination and limits. Manual page and prior token. limit 1–100. Automatic total_posts 1–10,000.
- Bulk input. Single profile
- Output clues. README examples illustrate success/message/data, posts, engagement, media, and a pagination_token. Actual dataset wrapper may vary.
- Output evidence. README JSON illustration. Formal result-row types and actual error and null behavior require an approved run.
- Billing. \$0.005 per published billable dataset-item event for the listed tiers. Per-result cost needs measured charges and counts.

[README](README.md) · [Input schema](input-schema.json) · [Output evidence](output-schema.json) · [OpenAPI](openapi.json) · [Pricing](pricing.json) · [Store](https://apify.com/apimaestro/linkedin-profile-posts)

## Public feedback

Apify shows 4.8/5 from 65 ratings. Sampled users praise ease and older-post pagination. Some request additional fields. [Reviews](https://apify.com/apimaestro/linkedin-profile-posts/reviews)

The Issues tab shows 67 total and 0 open. Reported regressions include accented profile URLs, dropped links, and wrong-profile results. [Issue sources](public-feedback.json)

## Implementation feasibility

Use consenting member exports or specifically approved member posting and reading scopes. Coverage of old content and media must be measured.

Proposed independent design. Post normalizer with scoped pagination and stable post IDs.

Apify reports the source files as hidden. A verified official repository or commercial reuse license was not found. The generated OpenAPI documents Actor invocation. [Source investigation](../master-report.md#source-code-availability)

## Acceptance and benchmark evidence

- Use a member with multiple approved posts. Compare author, post IDs, media and token advancement.
- Probe 09-B. Run only if A returns a usable token for the same authorized target. Compare IDs and inspect duplication or exhaustion.
- Planned Tier 2 cap for 09-A is $0.02 and for 09-B is $0.01.
- Actual output completeness, independent accuracy, performance, resource usage and charges are pending the approved run.

[Input templates and invalid-input probe](benchmark-input-templates.json)
