# Scoped Profile Details

Read one authorized profile and emit the supplied basic_info and profile sections. Supplied HTML can provide a subset of these fields.

## Input

Supply the profiles array inside sourceData. Include only records and fields that you have permission to process. Empty collections produce an empty result where applicable. An omitted collection or a missing source produces a structured Actor error.

See the [input schema](.actor/input_schema.json) for selectors, filters and limits, and the [workspace guide](../../README.md) for source mapping and the standalone build command.

Profile documents may also be supplied in sourceHtml. JSON-LD and page metadata identify the profile and provide a limited set of supplied attributes.

## Output

Results are written to the default dataset. RUN_SUMMARY records the input source and processing metrics. The six profile sections use the prior observed structure. Other field behavior requires comparison against additional real samples.

Live LinkedIn data acquisition is blocked. Source records determine available fields and coverage.

[Documented reference contract](../../competitor-research/public-research/actor-01-profile-detail/analysis.md)
