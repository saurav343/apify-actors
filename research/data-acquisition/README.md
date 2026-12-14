# CAP-01 Independent Data Acquisition — R&D Summary

**Date (UTC):** 2026-12-10  
**Target Capability:** `CAP-01` — Permitted live arbitrary LinkedIn profile acquisition without Bright Data, paid third-party APIs, API Maestro wrapping, customer LinkedIn passwords/cookies, or authentication/access-control bypass (`ENGINEERING_STANDARDS.md` Section 5).  
**Final Status for `CAP-01`:** **`BLOCKED`**

---

## 1. Executive Verdict

Under all simultaneous constraints in [ENGINEERING_STANDARDS.md](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/ENGINEERING_STANDARDS.md) Section 5, **automated live arbitrary LinkedIn profile extraction (`CAP-01`) cannot be implemented and remains `BLOCKED`.**

1. **Official LinkedIn APIs** provide **zero arbitrary third-party profile lookup** endpoints. Self-serve OIDC (`/v2/userinfo`) and Profile Details (`/rest/identityMe`) require 3-legged OAuth and return only limited fields for the signed-in member; Plus Tier, Partner Programs, and the DMA Member Data Portability API (`/rest/memberSnapshotData`) require formal partner/regulatory approval and still do not enable arbitrary third-party scraping for Apify Store resale.
2. **Open-source LinkedIn extraction packages** (`tomquirk/linkedin-api`, `EseToni/open-linkedin-api`, `eilonmore/linkedin-private-api`, `@trieb.work/voyager-api`, `joeyism/linkedin_scraper`, `austinoboyle/scrape-linkedin-selenium`, `stickerdaniel/linkedin-mcp-server`) all require LinkedIn credentials or `li_at` session cookies and violate LinkedIn User Agreement Section 8.2. Repositories marketed as "no cookies" (`brightdata/linkedin-scraper`, `Spectre-Scrape/linkedin-profile-scraper-no-cookies`, `scrapfly/scrapfly-scrapers`) are wrappers over paid commercial APIs/Actors (and `scrapfly-scrapers` carries a non-commercial **NPOSL-3.0** license).
3. **Free public archives and knowledge graphs** do not provide usable live profile data:
   - **Common Crawl (`CC-MAIN-2026-47`):** Verified `HTTP 404` (`0` captures) for `/in/` profiles while `robots.txt` was captured (`5` `HTTP 200` records).
   - **Wayback Machine CDX:** Shows historical `HTTP 999` errors (`2020-11-04`) and stale `2023–2024` captures for a prominent executive profile; unusable for live arbitrary lookup.
   - **Wikidata (`P6634`) / DBpedia:** Wikidata returned `HTTP 403` under generic bot policy headers and covers only notable public figures; DBpedia lacks a LinkedIn ontology mapping.
4. **Unauthenticated public guest HTML** is disallowed for automated scraping by LinkedIn User Agreement Section 8.2 (enforced via breach-of-contract summary judgment & permanent injunction in *hiQ v. LinkedIn*, Dec 2022) and `robots.txt`. Even on a single residential PoC `HTTP 200` response (`661,120` bytes) for a mega-public CEO profile, it lacked `member_urn`, `email`, `projects`, `certifications`, `languages`, and 15+ Actor 01 parity fields while embedding 6 sign-in modals and Cloudflare `__cf_bm` bot cookies.

---

## 2. Summary Status Table (`ENGINEERING_STANDARDS.md` Section 2)

| Track Evaluated | Verdict | Primary Blocking Reason | Report |
|---|---|---|---|
| **Official LinkedIn APIs & Programs** | `BLOCKED` | No arbitrary lookup endpoint; self-serve OAuth is self-only (`<=5` core fields); Partner/DMA APIs require gated approval & consent | [official-linkedin-apis.md](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/research/data-acquisition/official-linkedin-apis.md) |
| **Open-Source GitHub / PyPI / npm Tools** | `BLOCKED` | Require `li_at`/login cookies + private Voyager/DOM scraping, or wrap paid SaaS APIs (and/or NPOSL-3.0 license) | [open-source-audit.md](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/research/data-acquisition/open-source-audit.md) |
| **Common Crawl / Wayback / Wikidata / Guest HTML** | `BLOCKED` | Common Crawl has `0` `/in/` captures (`404`); Wayback is stale/hit `999`; Guest HTML violates ToS 8.2 & lacks parity fields | [candidate-evaluation.md](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/research/data-acquisition/candidate-evaluation.md) |
| **User-Supplied HTML / GDPR Archive (`sourceHtml`)** | `PARTIAL` | Permitted when profile owner supplies own HTML/export, but does not solve automated arbitrary lookup (`CAP-01`) | [candidate-evaluation.md](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/research/data-acquisition/candidate-evaluation.md) |
| **CAP-01 Overall Live Arbitrary Acquisition** | **`BLOCKED`** | Simultaneous constraints prohibit cookies, paid data APIs, and auth/ToS bypass | [blocker-report.md](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/research/data-acquisition/blocker-report.md) |

---

## 3. Artifacts Produced (`$0.00` Execution Cost)

- [README.md](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/research/data-acquisition/README.md) — Executive verdict and summary matrix.
- [official-linkedin-apis.md](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/research/data-acquisition/official-linkedin-apis.md) — OIDC, `/rest/identityMe`, legacy `/v2/me`, Partner Programs, and DMA portability API audit.
- [open-source-audit.md](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/research/data-acquisition/open-source-audit.md) — GitHub/PyPI/npm audit (licenses, commercial permissions, maintenance, cookie/API dependencies).
- [candidate-evaluation.md](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/research/data-acquisition/candidate-evaluation.md) — Cross-candidate feasibility matrix and live PoC observations.
- [blocker-report.md](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/research/data-acquisition/blocker-report.md) — Technical, legal/contractual, and parity blocker documentation plus policy unblock paths.
- [poc/run_poc.py](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/research/data-acquisition/poc/run_poc.py) — Bounded (`10s` timeout, no proxies, no auth/bypass, no spoofing) Python PoC script.
- [poc/poc-results.json](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/research/data-acquisition/poc/poc-results.json) — Sanitized, PII-redacted live HTTP observations (`$0.00` cost).
