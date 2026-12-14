# Open-Source LinkedIn Extraction Repositories & Packages Audit (CAP-01)

**Audit Date (UTC):** 2026-12-10  
**Scope:** Audit prominent open-source LinkedIn extraction repositories and packages on GitHub, PyPI, and npm to determine whether any library provides a legally compliant, commercially reusable, unauthenticated, independent live data acquisition mechanism for CAP-01.

---

## 1. Executive Verdict

**Verdict for Open-Source Libraries:** **`BLOCKED`** for CAP-01 under `ENGINEERING_STANDARDS.md` Section 5.

Every audited repository falls into one of three non-compliant categories:
1. **Voyager Private API Clients** — Reverse-engineer LinkedIn's undocumented internal `/voyager/api/...` endpoints and **require LinkedIn credentials or session cookies (`li_at`, `JSESSIONID`)**, violating both the *no customer LinkedIn passwords/cookies* constraint and LinkedIn User Agreement Section 8.2.
2. **Authenticated Browser Automation Scrapers** — Drive Selenium or Playwright with **saved user session cookies (`li_at` / `session.json` / browser profile import)**, violating both *no customer passwords/cookies* and *no auth/access-control bypass*.
3. **Misleadingly Named "No-Cookies / No-Login" SaaS Wrappers** — Open-source SDKs whose code actually delegates all extraction to **paid third-party APIs or closed external Actors** (Bright Data API, Apify closed Actor, ScrapFly API) and/or carry **non-commercial licenses (NPOSL-3.0)**.

---

## 2. Repository & Package Audit Matrix

| Repository / Package | Ecosystem / Latest Version | License | Commercial Reuse Permitted? | Maintenance Status | Auth / Cookies Required? | Underlying Mechanism | Compliant with Section 5 Constraints? |
|---|---|---|---|---|---|---|---|
| **`tomquirk/linkedin-api`** (`linkedin-api` on PyPI) | Python / PyPI `2.4.0` | **MIT** | Yes (code license), **but target ToS prohibits use** | PyPI `2.4.0` released 2026-12-04 (Python >=3.12); original GitHub repo experienced availability/404 issues; community forks exist (`nsandman/linkedin-api`) | **Yes** — email/password or `li_at` + `JSESSIONID` cookies | Undocumented private **Voyager API** (`www.linkedin.com/voyager/api/...`) | **No** (requires LinkedIn auth/cookies; hits `CHALLENGE` pages; uses private Voyager API) |
| **`EseToni/open-linkedin-api`** (`open-linkedin-api` on PyPI) | Python / PyPI `2.3.1` | **MIT** | Yes (code license), **target ToS prohibits use** | PyPI `2.3.1` released 2025-03-16 | **Yes** — `li_at` + `JSESSIONID` cookies / credentials | Undocumented private **Voyager API** | **No** (requires LinkedIn cookies; frequent status `410` / challenge failures) |
| **`eilonmore/linkedin-private-api`** (`linkedin-private-api` on npm) | TypeScript / npm `1.1.2` | **MIT** | Yes (code license), **target ToS prohibits use** | **Stale / Archived** (npm `1.1.2` published April 2022) | **Yes** — session credentials / cookies | Undocumented private **Voyager API** | **No** (unmaintained since 2022; requires LinkedIn auth; violates ToS) |
| **`@trieb.work/voyager-api`** | TypeScript / npm `1.0.14` | **ISC** | Yes (code license), **target ToS prohibits use** | **Stale** (npm `1.0.14` published Feb 2021) | **Yes** — browser session cookies (`li_at`) | Undocumented private **Voyager API** | **No** (unmaintained since 2021; requires cookies; violates ToS) |
| **`joeyism/linkedin_scraper`** (`linkedin-scraper` on PyPI) | Python / PyPI `3.1.4` | **Apache-2.0** | Yes (code license), **target ToS prohibits use** | Actively maintained (v3.x async Playwright + Pydantic rewrite; legacy v2.11.2 Selenium unmaintained) | **Yes** — `BrowserManager.load_session("session.json")` containing authenticated LinkedIn cookies | Headless browser (**Playwright**) scraping authenticated DOM | **No** (requires authenticated session file/cookies; violates Section 8.2) |
| **`austinoboyle/scrape-linkedin-selenium`** | Python | **MIT** | Yes (code license), **target ToS prohibits use** | **Stale / Outdated** (years without major maintenance; fragile DOM selectors) | **Yes** — explicitly requires `LI_AT` (`li_at` cookie) | Headless browser (**Selenium**) scraping authenticated DOM | **No** (outdated selectors; explicitly requires `li_at` cookie) |
| **`stickerdaniel/linkedin-mcp-server`** (`mcp-server-linkedin` on PyPI) | Python / PyPI `4.26.1` | **Apache-2.0** | Yes (code license), **target ToS prohibits use** | Active (continuous CI/CD releases through Dec 2026) | **Yes** — local authenticated browser profile / `--import-from-browser` cookies (`~/.linkedin-mcp`) | Browser automation via authenticated session | **No** (requires user's logged-in LinkedIn session cookies) |
| **`brightdata/linkedin-scraper`** | Python & Node.js | **Apache-2.0** | Wrapper only (requires paid Bright Data account) | Active | No LinkedIn cookies, **requires `BRIGHTDATA_API_TOKEN`** | Thin SDK calling **Bright Data cloud Scraper API** | **No** (directly violates *"No Bright Data dependency"* and *"No paid third-party data APIs"*) |
| **`Spectre-Scrape/linkedin-profile-scraper-no-cookies`** | TypeScript / Node.js | **Apache-2.0** | Wrapper only (calls paid external Apify Actor) | Active | No LinkedIn cookies, **requires `APIFY_API_TOKEN`** | Thin SDK invoking external closed Actor `spectre_scrape/linkedin-profile-scraper-no-cookies` | **No** (not independent extraction; delegates to external paid third-party Actor) |
| **`scrapfly/scrapfly-scrapers`** (`linkedin-scraper`) | Python | **NPOSL-3.0** | **No** (Non-Profit Open Software License 3.0 prohibits commercial deployment) | Maintained as educational examples | No LinkedIn cookies, **requires `SCRAPFLY_KEY`** | Calls **ScrapFly Anti-Scraping Protection (ASP)** proxy/browser-spoofing cloud API | **No** (non-commercial license; paid third-party API; uses ASP anti-bot bypass) |

---

## 3. Verification of Key Claims & Misconceptions

1. **"Open-source Python API without official LinkedIn approval" (`linkedin-api` / `open-linkedin-api` / `linkedin-private-api`):**
   - None of these libraries access official LinkedIn APIs or public unauthenticated pages. They emulate LinkedIn's private frontend **Voyager** protocol, require user credentials or `li_at` / `JSESSIONID` cookies, trigger security `CHALLENGE` / `410` checkpoints, and expose accounts to suspension or bans.
   - `linkedin-private-api` (April 2022) and `@trieb.work/voyager-api` (Feb 2021) are heavily stale relative to LinkedIn's GraphQL/Voyager schema changes.

2. **"No-cookies / no-login" GitHub repositories (`brightdata/linkedin-scraper`, `Spectre-Scrape/linkedin-profile-scraper-no-cookies`):**
   - Repositories advertised as "no cookies" or "no login" on GitHub are **thin client wrappers** over commercial cloud scraping backends (`BRIGHTDATA_API_TOKEN`, `APIFY_API_TOKEN` invoking a third-party Actor, or `SCRAPFLY_KEY` ASP unblocker). None implement standalone, free, compliant extraction.

3. **Non-commercial licensing trap (`scrapfly/scrapfly-scrapers`):**
   - Licensed under **NPOSL-3.0** (Non-Profit Open Software License 3.0), prohibiting commercial Apify Store productization even aside from its paid `SCRAPFLY_KEY` anti-bot dependency.

4. **Guest-HTML scripts (`requests` + `BeautifulSoup` tutorials):**
   - Unauthenticated guest-HTML snippets rely on browser User-Agent spoofing or paid residential/unblocker proxies once HTTP `999` or `/authwall` triggers, and as directly observed in our PoC (`poc/poc-results.json`), unauthenticated guest HTML cannot provide Actor 01 parity (missing `member_urn`, `email`, `projects`, `certifications`, `languages`, and structured career/count/badge metadata) while still violating LinkedIn User Agreement Section 8.2.
