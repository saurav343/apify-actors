# CAP-01 Technical & Legal Blocker Report

**Capability:** `CAP-01` — *Permitted live arbitrary LinkedIn profile acquisition (no cookies, no paid APIs, no auth bypass)*  
**Status (`ENGINEERING_STANDARDS.md` Section 2):** **`BLOCKED`**  
**Audit Date (UTC):** 2026-12-10  
**Related Evidence:** [poc-results.json](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/research/data-acquisition/poc/poc-results.json), [official-linkedin-apis.md](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/research/data-acquisition/official-linkedin-apis.md), [open-source-audit.md](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/research/data-acquisition/open-source-audit.md), [candidate-evaluation.md](file:///c:/Users/saura/OneDrive/Desktop/apify-actors/research/data-acquisition/candidate-evaluation.md)

---

## 1. Blocker Statement

Under the simultaneous constraints of `ENGINEERING_STANDARDS.md` Section 5:
1. No Bright Data dependency
2. No paid third-party data APIs
3. No API Maestro Actor as production backend
4. No customer LinkedIn passwords or cookies (`li_at`, `JSESSIONID`)
5. Use only permitted data sources and authorized access
6. Do not bypass authentication, access controls, rate limits, HTTP `999` walls, or CAPTCHAs

**`CAP-01` cannot be resolved and remains `BLOCKED`.** Every technically possible acquisition route violates at least one mandatory project constraint, LinkedIn contractual prohibition, or functional parity requirement.

---

## 2. Verified Technical Blockers

1. **No Official Arbitrary-Lookup Endpoint Exists:**
   - Self-serve OIDC (`/v2/userinfo`) and Profile Details (`/rest/identityMe`) require 3-legged OAuth per member and return only that authenticated user's own basic fields.
   - DMA Member Data Portability (`/rest/memberSnapshotData`) requires Regulatory Developer Products approval and covers only EEA members exporting their own account data.
   - LinkedIn Partner APIs require formal business/legal approval and do not license general public third-party profile scraping for Apify Store resale.
2. **All Unofficial Open-Source Scrapers Require Cookies or Paid APIs:**
   - Voyager clients (`tomquirk/linkedin-api` v2.4.0, `EseToni/open-linkedin-api` v2.3.1, `eilonmore/linkedin-private-api` v1.1.2, `@trieb.work/voyager-api` v1.0.14) and browser scrapers (`joeyism/linkedin_scraper` v3.1.4, `austinoboyle/scrape-linkedin-selenium`, `stickerdaniel/linkedin-mcp-server` v4.26.1) require LinkedIn credentials or `li_at` session cookies.
   - "No-cookies" GitHub SDKs (`brightdata/linkedin-scraper`, `Spectre-Scrape/linkedin-profile-scraper-no-cookies`, `scrapfly/scrapfly-scrapers`) are paid SaaS wrappers (`BRIGHTDATA_API_TOKEN`, external `APIFY_API_TOKEN` Actor, or `SCRAPFLY_KEY` ASP unblocker).
3. **Free Web Archives Hold No Usable Live `/in/` Snapshots:**
   - **Common Crawl (`CC-MAIN-2026-47`):** Verified live in PoC (`HTTP 404 No Captures found` for both a specific `/in/` URL and `matchType=prefix&filter=status:200` on `https://www.linkedin.com/in/`, while `https://www.linkedin.com/robots.txt` returned `5` `HTTP 200` captures).
   - **Wayback Machine CDX:** Verified live in PoC; contains `2020-11-04` `HTTP 999` blocks and `2023–2024` stale captures (~2 years old even for a prominent public CEO), unsuitable for live or general profile acquisition.
   - **Wikidata / DBpedia:** Wikidata SPARQL returned `HTTP 403` without Wikimedia-approved crawler headers and property `P6634` covers only notable public figures; DBpedia has no dedicated LinkedIn ontology property.
4. **Unauthenticated Guest HTML Fails Both Parity and Cloud Durability:**
   - Even when a single residential GET to a mega-public executive profile returned `HTTP 200 OK` (`661,120` bytes) in our PoC, it served Cloudflare bot-management cookies (`__cf_bm`), 6 sign-in/join modals (`has_join_or_signin_cta_in_html: true`), and lacked `member_urn`, `email`, `projects`, `certifications`, `languages`, `created_timestamp`, `connection_count`, `current_company_urn`, `top_education_school.urn`, badges, and structured dates/location codes.
   - Cloud datacenter IPs (Apify Cloud AWS workers) encounter `HTTP 999` / `/authwall` / Cloudflare challenges unless residential proxy rotation and anti-bot evasion are added — both prohibited under Section 5.

---

## 3. Verified Legal & Contractual Blockers

1. **LinkedIn User Agreement Section 8.2:** Explicitly prohibits using automated software, scripts, robots, crawlers, browser plugins, or add-ons to *"scrape or copy profiles and other data from the Services"* or override technical access controls.
2. **Post-*hiQ v. LinkedIn* Legal Baseline (Nov–Dec 2022):** While the Ninth Circuit held that scraping publicly visible unauthenticated pages did not constitute unauthorized access under the federal CFAA, the U.S. District Court (N.D. Cal.) granted summary judgment to LinkedIn on **breach of contract** under the User Agreement (Nov 2022), followed by a **December 2022 Consent Judgment and Permanent Injunction** ordering `$500,000` in damages, permanent deletion of scraped data/code, and permanently enjoining scraping.
3. **`robots.txt` Exclusion:** Direct PoC inspection of `https://www.linkedin.com/robots.txt` (`4,947` lines, `HTTP 200`) shows explicit `Disallow` directives covering `/authwall`, `/checkpoint/`, `/connections*`, `/profile/`, `/profile/view`, `/people/iweReconnectAction`, and `/companyDir*`, and Common Crawl confirms `CCBot` does not archive `/in/` pages.
4. **Non-Commercial OSS License Risk:** Example anti-bot scrapers such as `scrapfly/scrapfly-scrapers` are licensed under **NPOSL-3.0**, forbidding commercial redistribution.

---

## 4. Authorized Unblock Paths (Requires Explicit Policy Decision)

Per `ENGINEERING_STANDARDS.md` Section 5 and `actor-01/evidence/data-source-feasibility.md`, resolving `CAP-01` across Actor 01 and the remaining 19 LinkedIn Actors requires an explicit policy decision choosing one of:

1. **Licensed B2B Data Provider Partnership (Recommended for Parity):** Amend Section 5 to permit an enterprise data provider with an explicit **commercial redistribution / Apify Store reseller license** (e.g., Coresignal, Crustdata, or Bright Data Enterprise MSA).
2. **Official LinkedIn Partner Program Application:** Apply for Partner status (requires direct business/legal approval and still restricts commercial redistribution of third-party profiles).
3. **Re-scope Product to Authorized Self-Data / BYOK Mode:** Pivot Actor 01 away from arbitrary third-party lookup to:
   - Member-authorized OAuth (`/v2/userinfo` / `/rest/identityMe`) + user-exported GDPR ZIP/HTML (`sourceHtml`, `Profile.csv`, `Positions.csv`), OR
   - Bring-Your-Own-Key (BYOK) where the end customer supplies their own licensed commercial data provider API key.
