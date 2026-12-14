# Actor 01 — Data-Source Feasibility Under Project Constraints

## 1. Governing Project Constraints (`ENGINEERING_STANDARDS.md` Section 5)

All 6 constraints apply simultaneously:
1. **No Bright Data dependency.**
2. **No paid third-party data APIs.**
3. **No API Maestro Actor as production backend.**
4. **No customer LinkedIn passwords or cookies.**
5. **Use only permitted data sources and authorized access.**
6. **Do not bypass authentication, access controls, or CAPTCHAs.**

---

## 2. Feasibility Matrix Under Strict Constraints

| Candidate Option | Meets No-Paid-API Constraint? | Meets No-Customer-Cookies Constraint? | Meets No-Auth-Bypass / Permitted Access Constraint? | Provides 28 `basic_info` + Experience + Education + Projects + Certs + Languages? | Verdict |
|---|---|---|---|---|---|
| **Official LinkedIn Self-Serve OAuth (`/v2/userinfo`, `/rest/identityMe`)** | Yes | **No** (requires each user's OAuth login) | Yes | **No** (authenticated user only; lacks arbitrary lookup, projects, counts, full history) | **Insufficient / `BLOCKED` for arbitrary lookup** |
| **LinkedIn Partner Program APIs** | Free if approved, **but strictly gated** | Yes (app-level partner auth, subject to member privacy) | Yes | Partial/Partner-specific; requires LinkedIn legal/business Partner approval | **`BLOCKED` (no Partner approval)** |
| **LinkedIn DMA Member Data Portability API** | Yes | **No** (EEA member OAuth consent only) | Yes | Export of consenting user's own data only | **Insufficient / `BLOCKED` for arbitrary lookup** |
| **Unauthenticated HTML Scraping of `linkedin.com/in/*`** | Yes | Yes | **No** (authwall, anti-bot gates, LinkedIn User Agreement prohibition) | No reliable unauthenticated access to full sections/follower/company URNs | **`BLOCKED` by policy & Section 5 rules** |
| **Search-Engine Cached Snippets (Google/Bing SERP)** | No (SERP APIs cost \$ or hit anti-bot) | Yes | Fragile / Incomplete | **No** (missing full employment history, projects, counts, URNs, badges) | **Insufficient (`PARTIAL` snippets only)** |
| **User-Supplied Authorized HTML (`sourceHtml`)** | Yes | Yes | Yes | Only whatever the authorized caller exports/supplies | **MVP fallback only (not automated live scraping)** |
| **Paid Commercial Data Providers (Bright Data, Coresignal, PDL, Crustdata, EnrichLayer)** | **No** (violates "No Bright Data / No paid third-party APIs" constraint; also requires commercial redistribution license) | Yes | Vendor-managed | High (varies by vendor) | **Excluded by current Section 5 constraint** |

---

## 3. Honest Blocker Conclusion

**Under the simultaneous constraints of (a) no customer LinkedIn login/cookies, (b) no paid third-party data APIs / no Bright Data, (c) no wrapping API Maestro, and (d) no bypassing authentication or access restrictions, automated live extraction of arbitrary LinkedIn profiles is technically and policy-wise `BLOCKED`.**

Per `ENGINEERING_STANDARDS.md` Section 5, this blocker is reported transparently rather than hidden behind synthetic tests or unauthorized scraping.

## 4. Paths to Unblock (Requires Explicit Policy Decision From You)

To unblock live extraction across Actor 01 and the remaining 19 LinkedIn Actors, one of the following must be approved:
1. **Licensed Commercial Provider Integration:** Relax the "no paid third-party data APIs" rule for a vetted provider with an explicit **Apify Store commercial redistribution / white-label reseller agreement** (e.g., Coresignal Enterprise, Crustdata Enterprise, or Bright Data Partner MSA).
2. **Official LinkedIn Partner Program Application:** Apply for LinkedIn Partner access (long enterprise approval cycle; commercial redistribution usually restricted).
3. **Scope Adjustment to Authorized/BYOK Workflows:** Position the Actor explicitly for **member-authorized OAuth / exported HTML** or **Bring-Your-Own-Key (BYOK)** where the customer connects their own licensed provider key.
