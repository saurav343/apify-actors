# Actor 01 — Accuracy Report

**Status:** Live accuracy against our Actor is **`BLOCKED`** (0 live profiles extracted by our Actor).

## 1. Competitor Output Consistency Audit (`Y6hzd89MsikEKb7Ii`)

Checked structural and internal consistency of the downloaded benchmark JSON (`d:\dataset_linkedin-profile-detail_2026-12-10_10-15-47-403.json`):

- **Identity consistency:** `basic_info.public_identifier`, `basic_info.profile_url`, `basic_info.urn`, and `experience[0].skills_url` all consistently reference the same profile URN/slug.
- **Top education consistency:** `basic_info.top_education_school.name` and `.logo_url` match `education[0].school` and `.school_logo_url`.
- **Minor ID inconsistency observed in competitor output:** `basic_info.top_education_school.urn` (`"751011"`) differs from `education[0].school_id` (`"100054753"`), showing that even competitor outputs require independent field validation against LinkedIn ground truth.
- **Email behavior:** Input had `includeEmail: true`, and `basic_info.email` returned `null` (confirming email discovery is best-effort and often `null` when no public/matched email is found).
- **Empty string vs null conventions:** Competitor uses `""` for empty `about`, `postal_code`, `current_company`, `current_company_urn`, and `null` for `email`.

## 2. Our Actor Accuracy Audit

- **Synthetic Fixture (`rdBZDfU5B1PHuGX9c`)**: 100% deterministic match against `fixtures/expected_output.json`, **but synthetic data does not measure real-world accuracy**.
- **Negative Cloud Runs (`eMZGHqy8VCf7IbBsp`, `ibhh3vYeR9airglL7`, `jMVPbgfcdQ2k5Kmk2`)**: 100% accurate failure behavior (`SOURCE_UNAVAILABLE` / `SOURCE_NOT_FOUND`), zero fabricated records.
- **Live Accuracy Rate**: `N/A — BLOCKED` pending a permitted live data source.
