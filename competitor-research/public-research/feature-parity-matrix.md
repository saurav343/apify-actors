# Feature parity matrix

[Current local processing, export and gap evidence](../../audit/capability-matrix.json) covers the TypeScript implementation. This document records the competitor acceptance targets.

All capability rows are **PLANNED**. Published Actor docs define the initial test targets. Per-Actor analysis links give schema fields, output clues, public reports, independent source and estimated cost. Live capability promotion follows the [workspace engineering standards](../../ENGINEERING_STANDARDS.md).

| Actor | Documented pagination and limits | Documented batch input | Acceptance target after approval |
|---|---|---|---|
| 01 [Profile details](actor-01-profile-detail/analysis.md) | None exposed | Single identifier | Verify a full authorized reference profile, section presence, nested field types, and disabling email. |
| 02 [Company details](actor-02-company-detail/analysis.md) | None exposed | Array up to 1,000 | Match each result to its requested company and compare basic fields to the authorized company record. Label missing and optional values. |
| 03 [Profile search](actor-03-profile-search-scraper/analysis.md) | No caller page field. Runtime paging remains unknown. | Single filtered query | Check a uniquely named consented target and explicit title/location constraints. Compare returned identity to the approved record. |
| 04 [Company search](actor-04-companies-search-scraper/analysis.md) | Manual page_number. limit 1–50, default 50. | Single query with multi-value filters | Compare result membership and filter values against the authorized company set. Check page progression and dedupe by organization ID. |
| 05 [Batch profile details](actor-05-profile-batch-scraper-no-cookies-required/analysis.md) | None exposed | Array up to 1,000 | Check mixed identifier forms, stable attribution, duplicates, and one-row-vs-wrapper output. Keep email disabled. |
| 06 [Full profile sections](actor-06-profile-full-sections-scraper/analysis.md) | None exposed | Array up to 500 | Choose profiles with independently known skills, roles and localized content. Compare nested fields and distinguish empty sections from extraction failure. |
| 07 [Company employees](actor-07-company-employees-scraper-no-cookies/analysis.md) | README advertises pagination with no caller page input | Single company in the schema | Use a controlled company and compare current employment, exact titles and any Boolean filter behavior against its consented roster. |
| 08 [Batch company posts](actor-08-company-posts-batch-scraper-no-cookies/analysis.md) | Per-company limit. No caller page field. | Array up to 1,000 | Confirm one result per authorized company when available, stable post IDs, source attribution, and applied caps. |
| 09 [Profile posts](actor-09-profile-posts/analysis.md) | Manual page and prior token. limit 1–100. Automatic total_posts 1–10,000. | Single profile | Use a member with multiple approved posts. Compare author, post IDs, media and token advancement. |
| 10 [Batch profile posts](actor-10-batch-profile-posts-scraper/analysis.md) | Automatic per-profile pagination by total_posts. No caller page field. | Array up to 1,000 | Measure per-profile cap, identifier isolation, duplicate suppression, and linkage to each consenting profile. |
| 11 [Post search](actor-11-posts-search-scraper-no-cookies/analysis.md) | Manual page with limit 1–50, or automatic total_posts 1–10,000. | Single query with multi-value author/company filters | Verify a known unique phrase on test content, approved source filters, sorting and consistent page IDs. |
| 12 [Company posts](actor-12-company-posts/analysis.md) | Manual page_number and limit 1–100. | Single company | Verify organization author, selected sort, unique pages, and normalized media and engagement fields. |
| 13 [Post details](actor-13-post-detail/analysis.md) | None exposed | Array up to 1,000 | Check both URL and numeric ID forms, attribution, media metadata and reference post IDs. |
| 14 [Job search](actor-14-jobs-scraper-api/analysis.md) | Manual page_number and limit 1–100. | Single filtered query | Constrain by a controlled employer ID and verify filter and page behavior against its live ATS listings. |
| 15 [Job details](actor-15-job-detail/analysis.md) | None exposed | Array up to 100 | Verify title, employer, description, location and any salary against employer records. Differentiate withdrawn or expired jobs. |
| 16 [Profile reactions](actor-16-profile-reactions/analysis.md) | Per-profile cap drives collection. No caller page field. | Array up to 1,000 | Confirm reacting profile and allowed destination post, and compare event charges to both dataset rows and nested reactions. |
| 17 [Post reactions](actor-17-post-reactions/analysis.md) | Shared page_number across batch, limit 1–100 per post. | Array up to 1,000 | Verify known reaction type and permitted reactor representation using a controlled test post. |
| 18 [Profile comments](actor-18-profile-comments/analysis.md) | Automatic through limit, no caller page field. | Array up to 100 | Verify comment ownership, approved post linkage and timestamps. Compare an invalid limit with an empty real result. |
| 19 [Post comments and engagements](actor-19-post-comments-replies-engagements-scraper-no-cookies/analysis.md) | Manual page_number and limit 1–100 per post. | Array up to 500 | Check known comment and reply linkage on a controlled post, sort ordering, duplicates, nesting and actual charged item count. |
| 20 [Post reshares](actor-20-post-reshares/analysis.md) | Manual shared page_number with a per-post limit of 1–100. | Array up to 1,000 | Check known participant reshare, relation to original post, timestamps if present, and page exhaustion. |

## Cross-Actor verification

| Capability | Evidence needed for verification |
|---|---|
| Input contract | Compare supported formats, required/optional/default fields, empty/malformed payloads and the received errors. Test valid values with authorized fixtures. |
| Output contract | Compare JSON paths and types recursively. Distinguish a missing field from null, empty text and empty arrays. Document wrapper vs row counts and duplicate/retry behavior. |
| Identity and scope | Confirm every result matches an approved input or query scope. Compare canonical IDs, author attribution and per-item errors. |
| Fidelity | Independently verify fields against contemporary authorized references. Record correct, missing, mismatched and uncheckable field counts. |
| Cost and performance | Record run timing, allocated and measured memory where available, compute units, dataset size and billed events. Calculate cost per verified item. |
| Data source | Establish rights, scope, available fields, retention terms and a measurable success path for the independent source. Track narrower features as `PARTIAL` and unsupported required scopes as `BLOCKED`. |
