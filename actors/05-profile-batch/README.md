# Scoped Profile Batch

Match multiple authorized profile identifiers and retain each matched profile's available sections.

## Input

Supply the profiles array inside sourceData. Include only records and fields that you have permission to process. Empty collections produce an empty result where applicable. An omitted collection or a missing source produces a structured Actor error.

See the [input schema](.actor/input_schema.json) for selectors, filters and limits, and the [workspace guide](../../README.md) for source mapping and the standalone build command.



## Output

Results are written to the default dataset. RUN_SUMMARY records the input source and processing metrics. The result contract is provisional until compared with observed reference runs.

Live LinkedIn data acquisition is blocked. Source records determine available fields and coverage.

[Documented reference contract](../../competitor-research/public-research/actor-05-profile-batch-scraper-no-cookies-required/analysis.md)
