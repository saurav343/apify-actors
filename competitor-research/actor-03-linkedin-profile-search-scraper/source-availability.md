# Actor 03 — Source Code & Documentation Availability (`apimaestro/linkedin-profile-search-scraper`)

## 1. Apify Platform Source Visibility

| Check | Observed Value | Evidence Source |
|---|---|---|
| **Actor Identifier** | `apimaestro/linkedin-profile-search-scraper` (`pIyH7237rHZBxoO7q`) | `GET /v2/acts/apimaestro~linkedin-profile-search-scraper` |
| **`isSourceCodeHidden`** | **`True`** | `GET /v2/acts/apimaestro~linkedin-profile-search-scraper` |
| **Version / Source Type** | `0.0` (`sourceType: SOURCE_FILES`, tag `latest`) | `GET /v2/acts/apimaestro~linkedin-profile-search-scraper` |
| **Default Build** | `0.0.38` (`EwkaUpROHUSKRG1TC`, finished `2026-12-02T23:43:11.047Z`) | `GET /v2/acts/apimaestro~linkedin-profile-search-scraper/builds/default` |
| **Actor Template** | `python-start` | `actorDefinition.meta.templateId` |
| **Developer Identity Verified** | `True` (Apify Partner since `2026-10-09T00:00:00.000Z`) | `https://apify.com/apimaestro/linkedin-profile-search-scraper` |
| **Output Schema (`actorDefinition.output`)** | **`False`** (`storages.dataset.views: {}`) | `builds/default` |

## 2. GitHub & Open-Source License Verification

- **Publisher GitHub Account (`https://github.com/apimaestro`):** Checked via `GET https://api.github.com/users/apimaestro` — account exists (created `2025-03-20T20:49:07Z`), **`public_repos: 0`**, **`public_gists: 0`**.
- **Open-Source License:** **None (`PROPRIETARY / CLOSED SOURCE`)**. No MIT, Apache-2.0, GPL, or other repository license exists for API Maestro Actors.
- **Third-Party GitHub References:** GitHub search results mentioning `apimaestro` (e.g., `sergebulaev/linkedin-skills`, `strands-apify`, `shrushtiimehta/neuro-san-annual-report-reader`, `foxck016077/awesome-apify-actors`) are **external API callers, AI agent skills, or curated actor lists** — **not** API Maestro Actor source code. Unrelated `nimbupaniai/apimaestro-*` repositories belong to an unrelated API design tool.

## 3. Public Artifacts Retrieved (Free Read-Only)

- `metadata.json`: Retrieved (`200 OK`)
- `README.md`: Retrieved (`True`)
- `input-schema.json`: Retrieved (`True`)
- `pricing.json`: Retrieved (`200 OK`)
- **Output Schema:** `UNVERIFIED` — No JSON output preview in `README.md` and no `outputSchema` in `actorDefinition`.

## 4. Engineering Standards & Feasibility Classification

- **Competitor Source Access:** `BLOCKED` (closed source, proprietary Apify build; unauthorized reverse engineering or access-control bypass prohibited under `ENGINEERING_STANDARDS.md` Section 5).
- **Our Replacement Status:** `PLANNED` (`SCHEMA_READY` only for documented input parameters; live extraction parity **`BLOCKED`** pending permitted data-acquisition path — `BLOCKED` under Section 5 — LinkedIn people search requires authentication/cookies or paid third-party people-data APIs; email guessing also conflicts with Section 5 email permission rules.).
