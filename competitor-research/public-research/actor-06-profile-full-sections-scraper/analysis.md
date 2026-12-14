# 06. Full profile sections

P2.2 · Apify Actor `5fajYOBUfeb6fgKlB` · public build `0.1.127` · 2026-12-10

## Published functionality

Batch array of 1–500 profiles when present. The schema omits an explicit required list. Optional email and locale. Sections advertised include skills, recommendations, honors and project history.

Required fields in the input schema: none declared.

Optional fields in the input schema: `usernames`, `includeEmail`, `locale`.

- Pagination and limits. None exposed
- Bulk input. Array up to 500
- Output clues. Section availability depends on the reference profile and its locale data. No published row shape.
- Output evidence. README section list. Formal result-row types and actual error and null behavior require an approved run.
- Billing. \$0.01 per published billable dataset-item event for the listed tiers. Per-result cost needs measured charges and counts.

[README](README.md) · [Input schema](input-schema.json) · [Output evidence](output-schema.json) · [OpenAPI](openapi.json) · [Pricing](pricing.json) · [Store](https://apify.com/apimaestro/linkedin-profile-full-sections-scraper)

## Public feedback

Apify shows 5.0/5 from 8 ratings. One visible written review gives general praise. [Reviews](https://apify.com/apimaestro/linkedin-profile-full-sections-scraper/reviews)

The Issues tab shows 49 total and 0 open. Reports raise incomplete skills, missing role descriptions, and ambiguity between zero recommendations and extraction errors. [Issue sources](public-feedback.json)

## Implementation feasibility

Consented profile exports and, where applicable, approved member portability. Account export may omit categories or data belonging to other people.

Proposed independent design. Versioned member export adapter with locale-aware mapping.

Apify reports the source files as hidden. A verified official repository or commercial reuse license was not found. The generated OpenAPI documents Actor invocation. [Source investigation](../master-report.md#source-code-availability)

## Acceptance and benchmark evidence

- Choose profiles with independently known skills, roles and localized content. Compare nested fields and distinguish empty sections from extraction failure.
- Probe 06-B. Check the selected locale on a consenting member who provided it. Observe fallback and section coverage.
- Planned Tier 2 cap for 06-A is $0.03 and for 06-B is $0.02.
- Actual output completeness, independent accuracy, performance, resource usage and charges are pending the approved run.

[Input templates and invalid-input probe](benchmark-input-templates.json)
