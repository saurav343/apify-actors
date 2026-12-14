# Actor 16 — Source Code & Documentation Availability (`apimaestro/linkedin-profile-reactions`)

## 1. Apify Platform Source Visibility

| Check | Observed Value | Evidence Source |
|---|---|---|
| **Actor Identifier** | `apimaestro/linkedin-profile-reactions` (`FNhKFjeL8hWQtMeZI`) | `GET /v2/acts/apimaestro~linkedin-profile-reactions` |
| **`isSourceCodeHidden`** | **`True`** | `GET /v2/acts/apimaestro~linkedin-profile-reactions` |
| **Version / Source Type** | `0.1` (`sourceType: SOURCE_FILES`, tag `latest`) | `GET /v2/acts/apimaestro~linkedin-profile-reactions` |
| **Default Build** | `0.1.36` (`j4j7yrJSy28PgpOus`, finished `2026-12-02T23:42:12.822Z`) | `GET /v2/acts/apimaestro~linkedin-profile-reactions/builds/default` |
| **Actor Template** | `python-start` | `actorDefinition.meta.templateId` |
| **Developer Identity Verified** | `True` (Apify Partner since `2026-10-09T00:00:00.000Z`) | `https://apify.com/apimaestro/linkedin-profile-reactions` |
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
- **Output Schema:** Partial Output Preview JSON in `README.md` (with syntax glitches); no formal `outputSchema` in `actorDefinition`.

## 4. Engineering Standards & Feasibility Classification

- **Competitor Source Access:** `BLOCKED` (closed source, proprietary Apify build; unauthorized reverse engineering or access-control bypass prohibited under `ENGINEERING_STANDARDS.md` Section 5).
- **Our Replacement Status:** `PLANNED` (`SCHEMA_READY` only for documented input parameters; live extraction parity **`BLOCKED`** pending permitted data-acquisition path — `BLOCKED` under Section 5 — LinkedIn profile reaction feeds (`/recent-activity/reactions/`) are strictly gated behind member authentication.).
