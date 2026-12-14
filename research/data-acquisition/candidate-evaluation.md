# Candidate Data Source Evaluation & PoC Findings (CAP-01)

**Evaluation Date (UTC):** 2026-12-10  
**PoC Evidence File:** [poc-results.json](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/research/data-acquisition/poc/poc-results.json)  
**PoC Script:** [run_poc.py](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/research/data-acquisition/poc/run_poc.py)  
**Total PoC Execution Cost:** `$0.00`

---

## 1. PoC Execution Constraints & Methodology

The isolated PoC ran via `actor01-profile\.venv\Scripts\python.exe` with:
- `timeout = 10.0s` per request
- `User-Agent: apify-actors-rd-poc/1.0 (python-httpx; bounded-10s; no-bypass)` (no browser/bot spoofing)
- `proxies_used = false`, `auth_cookies_used = false`, `bypass_attempted = false`
- Single unauthenticated HTTP GET to one public executive profile URL (`https://www.linkedin.com/in/[REDACTED]`) with `follow_redirects = false` and `0` retries on blocks.

---

## 2. Live PoC Observations

### 2.1 Unauthenticated HTTP GET to Public LinkedIn URL
- **Observed Status:** `HTTP 200 OK` (`661,120` uncompressed bytes; `64,500` compressed `Content-Length`), served via Cloudflare (`server: cloudflare`, `cf-ray: a67beae1ed4cc46f-DEL`, `x-li-fabric: prod-ltx1`, `x-li-pop: cf-prod-ltx1-x`, cookies `fid, JSESSIONID, lang, bcookie, bscookie, lidc, __cf_bm`).
- **Observed Structure (`guest_html_structure`):**
  - Contained 1 JSON-LD `<script type="application/ld+json">` `@graph` (`Article`, `DiscussionForumPosting`, `Person`, `WebPage`) exposing only basic keys (`author.name`, `author.url`, `headline`, `image.url`, `interactionStatistic.userInteractionCount`, `datePublished`, `dateModified`, `url`).
  - Contained guest DOM sections: `top-card-layout`, `summary`, `instructor-courses`, `articles`, `posts`, `experience`, `educationsDetails`, `browsemap`, `related-posts`, alongside 6 `modal__wrapper` sign-in/join modals (`has_join_or_signin_cta_in_html: true`).
  - **Absent from observed payload:** `has_member_urn_in_html: false`, `has_email_pattern_in_html: false`, and no `projects`, `certifications`, or `languages` sections. Also missing Actor 01 target keys such as `created_timestamp`, `connection_count`, `current_company_urn`, `top_education_school.urn`, `is_premium`, `is_creator`, `is_top_voice`, `open_to_work`, `primary_locale`, and structured `location.postal_code`/`country_code`.
- **Important Caveat:** A single `200 OK` from a local residential IP on one globally prominent CEO profile does **not** generalize to cloud datacenter execution (Apify Cloud AWS IPs face `HTTP 999` / Cloudflare `__cf_bm` / `/authwall` blocks) or to typical non-influencer LinkedIn profiles.
- **LinkedIn `robots.txt` Check:** Returned `HTTP 200 OK` (`4,947` lines) explicitly disallowing `/authwall`, `/checkpoint/`, `/connections*`, `/profile/`, `/profile/view`, `/people/iweReconnectAction`, `/companyDir*`, etc.

### 2.2 Common Crawl CDX Index (`index.commoncrawl.org`)
- `https://index.commoncrawl.org/collinfo.json` returned `HTTP 200 OK`, exposing `130` crawl collections (latest: `CC-MAIN-2026-47` — *November 2026 Index*).
- Probing `https://index.commoncrawl.org/CC-MAIN-2026-47-index`:
  - Specific public profile URL (`https://www.linkedin.com/in/[REDACTED]`): **`HTTP 404` (`0` records — `"No Captures found"`)**.
  - Prefix query (`url=https://www.linkedin.com/in/&matchType=prefix&filter=status:200&limit=5`): **`HTTP 404` (`0` records — `"No Captures found"`)**.
  - Broad wildcard (`url=www.linkedin.com/in/*`, run 1): **`HTTP 400`** (`RemoteDisconnected('Remote end closed connection without response')`).
  - `https://www.linkedin.com/robots.txt`: **`HTTP 200` (`5` captures in `CC-MAIN-2026-47`, timestamps `2026-11-06` to `2026-11-07`, `text/plain`)**.
- Probing historical `CC-MAIN-2024-51-index`: **`HTTP 502 Bad Gateway`**.
- **Takeaway:** Common Crawl actively crawls `linkedin.com/robots.txt`, honors `CCBot` disallow rules, and holds **0 usable `/in/` profile snapshots** in the latest index.

### 2.3 Wayback Machine CDX API (`web.archive.org/cdx/search/cdx`)
- Returned `HTTP 200 OK` for the single executive profile test URL:
  - `any_status`: Returned 2019 `warc/revisit` rows plus a `2020-11-04` **`statuscode: "999"` (`text/html`)** capture — demonstrating LinkedIn blocks even Internet Archive crawlers with HTTP `999`.
  - `status_200_only`: Returned `5` captures ranging from `2023-12-15` to `2024-12-10` (~2 years stale as of 2026-12-10).
- **Takeaway:** Not live data, stale by years even for famous public executives, sparse/blocked for ordinary profiles, and subject to `robots.txt` / retroactive exclusion.

### 2.4 Wikidata SPARQL (`query.wikidata.org/sparql`)
- Returned **`HTTP 403`** (`Please respect our robot policy https://w.wiki/4wJS when crawling us`).
- Structurally, Wikidata property `P6634` (*LinkedIn personal profile ID*) covers only notable individuals with Wikidata entries (a negligible fraction of LinkedIn's 1B+ members) and lacks LinkedIn URNs, badges, follower/connection counts, and live career parity.

With the configured Wikimedia contact, an exact `P6634` query for the four consented profile fixtures returned HTTP 200. The published control matched one item and each fixture matched zero. The query returned counts only. Wikidata therefore provides no profile records for this registered acceptance set. [Official property](https://www.wikidata.org/wiki/Property:P6634) · [Exact coverage evidence](../../test-results/wikidata-profile-eligibility/exact-profile-coverage.json)

---

## 3. Comprehensive Candidate Evaluation Matrix

| Candidate Source | Cost | Auth / Cookies Required? | Live Arbitrary Lookup? | Section & Field Completeness vs. Actor 01 (6 sections, 28 `basic_info` keys) | Legal / Policy / Technical Compliance | Verdict (`ENGINEERING_STANDARDS.md`) |
|---|---|---|---|---|---|---|
| **Official Self-Serve OIDC (`/v2/userinfo`)** | `$0` | Yes (per-member 3-legged OAuth) | **No** (signed-in member only) | Very Low (~5 identity/email fields only) | Permitted for member login only | **`BLOCKED`** |
| **Verified on LinkedIn (`/rest/identityMe`)** | `$0` (Plus tier requires BizDev approval) | Yes (per-member 3-legged OAuth) | **No** (signed-in member only) | Low-Partial (Plus adds only 1 current role + 1 latest school; prohibits hiring use) | Permitted only with certification + member consent | **`BLOCKED`** |
| **LinkedIn Partner Programs** | Enterprise negotiation | Partner-provisioned | **No** (no cold arbitrary profile dumping) | Vertical-specific | Closed/gated; Apify Store resale prohibited | **`BLOCKED`** |
| **DMA Member Data Portability API** | `$0` (Regulatory approval required) | Yes (EEA member OAuth) | **No** (export own data only) | High for consenting EEA member (`memberSnapshotData`), 0 for third parties | Strictly regulated EEA portability only | **`BLOCKED`** |
| **Open-Source Voyager / Browser Scrapers** (`linkedin-api`, `linkedin_scraper`, etc.) | `$0` | **Yes** (`li_at`, `JSESSIONID`, credentials) | Yes *only with stolen/customer cookies* | High when authenticated, breaks on challenges | **Violates Section 5 (no cookies) & LinkedIn ToS 8.2** | **`BLOCKED`** |
| **Open-Source Paid-API Wrappers** (`brightdata/linkedin-scraper`, `Spectre-Scrape`, `scrapfly-scrapers`) | Paid (`$$$`) | API keys required | Delegates to paid APIs/Actors | Vendor-dependent | **Violates Section 5 (no paid APIs/Bright Data) & NPOSL-3.0** | **`BLOCKED`** |
| **Direct Unauthenticated Guest HTML** (`linkedin.com/in/*`) | `$0` | No | Fragile (residential IP gave 1x `200`; cloud datacenter IPs hit `999`/Cloudflare) | **Incomplete** (PoC lacked URNs, email, projects, certs, languages, counts/badges, structured dates/locations) | **Violates LinkedIn User Agreement 8.2, `robots.txt`, & Section 5** | **`BLOCKED`** |
| **Common Crawl CDX Index** | `$0` | No | **No** (`404 No Captures found` in `CC-MAIN-2026-47`; `CCBot` blocked) | None (`0` captures) | Permitted public archive, holds no `/in/` data | **`BLOCKED`** |
| **Wayback Machine CDX API** | `$0` | No | **No** (stale 2023–2024 captures, 2020 `999` error) | Partial / Stale / Sparse for non-notables | Permitted archive, unusable for live extraction | **`BLOCKED`** (`PARTIAL` stale archive only) |
| **Wikidata (`P6634`) & DBpedia** | `$0` | No | **No** (notable public figures only; DBpedia lacks LinkedIn ontology) | Very Low | Permitted open knowledge graph; extreme coverage gap | **`BLOCKED`** |
| **Search-Engine SERP Snippets** | Paid API (`$`) or anti-bot block | No | Fragile | Very Low (snippet title/description only) | Paid SERP APIs violate Section 5; direct scraping blocked | **`BLOCKED`** |
| **Caller-Supplied HTML / GDPR Export (`sourceHtml` / ZIP CSVs)** | `$0` | Member exports own data | **No** (requires caller/owner to supply HTML or CSVs) | Whatever owner exports (`Profile.csv`, `Positions.csv`, `Education.csv`, `Projects.csv`) | **Permitted fallback** (`actor01-profile` already supports `sourceHtml`) | **`PARTIAL`** (not automated live lookup) |
| **Paid Commercial Data Providers** (Coresignal, Crustdata, Bright Data, PDL) | Paid (`$$$`) | Vendor API key | Yes | High (vendor-dependent) | **Excluded by Section 5** (*"No Bright Data / No paid third-party data APIs"*) | **`BLOCKED`** (by current policy) |
