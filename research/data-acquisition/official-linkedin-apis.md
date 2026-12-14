# Official LinkedIn APIs & Partner Programs Audit (CAP-01)

**Audit Date (UTC):** 2026-12-10  
**Scope:** Evaluate all official LinkedIn APIs and regulatory data-portability programs against CAP-01 (*independent live arbitrary LinkedIn profile acquisition* under `ENGINEERING_STANDARDS.md` Section 5 constraints).

---

## 1. Executive Summary

**Verdict for Official LinkedIn APIs:** **`BLOCKED`** for CAP-01 arbitrary profile lookup.

No official self-serve or partner LinkedIn API permits an unapproved third-party application (or an Apify Store Actor) to accept an arbitrary LinkedIn username, URL, or member URN and return full profile sections (`basic_info`, `experience`, `education`, `projects`, `certifications`, `languages`) without either:
1. Per-member 3-legged OAuth consent (returning only that logged-in member's own data, and still missing most target fields), or
2. Formal enterprise Partner Program / Regulatory Developer Product approval (with strict vertical restrictions and no general arbitrary third-party profile dumping).

---

## 2. Detailed Program & Endpoint Matrix

| Official Program / API | Approval & Auth Model | Exact Endpoints | Required Scopes | Returned Fields | Arbitrary Third-Party Lookup? | Status for CAP-01 |
|---|---|---|---|---|---|---|
| **Sign In with LinkedIn using OpenID Connect** | Self-serve; 3-legged OAuth 2.0 (authenticated member only) | `https://www.linkedin.com/oauth/.well-known/openid-configuration`<br>`https://www.linkedin.com/oauth/v2/authorization`<br>`https://www.linkedin.com/oauth/v2/accessToken`<br>`GET https://api.linkedin.com/v2/userinfo`<br>`https://www.linkedin.com/oauth/openid/jwks` | `openid`, `profile`, `email` | `sub`, `name`, `given_name`, `family_name`, `picture`, `email`, `email_verified` | **No** (signed-in member only) | `BLOCKED` |
| **Verified on LinkedIn — Profile Details API (Dev / Lite Tiers)** | Self-serve / Lite review; 3-legged OAuth 2.0 | `GET https://api.linkedin.com/rest/identityMe` (`LinkedIn-Version` header required) | `r_profile_basicinfo` (plus `r_verify` / `r_verify_details` on `/verificationReport`) | `id`, `basicInfo.firstName`, `basicInfo.lastName`, `basicInfo.primaryEmailAddress`, `basicInfo.profilePicture`, `profileUrl` (`profile-thirdparty-redirect/...`) | **No** (signed-in member only) | `BLOCKED` |
| **Verified on LinkedIn — Plus Tier** | Gated: LinkedIn Business Development approval + Partner Certification; 3-legged OAuth (`/identityMe`), 2-legged OAuth (`/validationStatus`) | `GET https://api.linkedin.com/rest/identityMe`<br>`/rest/verificationReport`<br>`/rest/validationStatus` (up to 500 members for validation checks) | `r_profile_basicinfo`, `r_most_recent_education`, `r_primary_current_experience`, `r_verify_details` | Basic info + `primaryCurrentPosition` (`title`, `companyName`, `companyPageUrl`, `companyLogo`, `startedOn`) + `mostRecentEducation` (`schoolName`, `degreeName`, `fieldOfStudy`, `schoolLogo`) | **No** (3-legged member consent for profile details; no full career history, projects, certifications, languages, counts, or cold URL lookup; prohibits hiring/employment screening) | `BLOCKED` |
| **Legacy Profile API (`/v2/me`, `r_liteprofile`, `r_basicprofile`)** | Legacy `r_liteprofile` / `r_emailaddress` deprecated in favor of OIDC; `r_basicprofile` restricted to approved partners | `GET https://api.linkedin.com/v2/me` | `r_liteprofile` (deprecated), `r_basicprofile` (restricted) | `id`, `firstName`, `lastName`, `profilePicture`; `r_basicprofile` added `headline`, `maidenName`, `vanityName` | **No** (self-lookup only; partner approval explicitly discouraged/rejected if requested solely for `vanityName`) | `BLOCKED` |
| **LinkedIn Partner Programs (Talent / Sales / Marketing / Compliance)** | Rigorous enterprise business/legal vetting (months); closed/restricted onboarding (e.g., SNAP) | Partner-specific vertical endpoints (ATS, CRM, compliance) | Partner-provisioned scopes | Vertical-specific HR/CRM/compliance payloads; strict contractual prohibitions against data aggregation or redistribution | **No** (no cold arbitrary profile scraping API; commercial Apify Store redistribution prohibited) | `BLOCKED` |
| **DMA Member Data Portability API (Regulatory Developer Products)** | Gated: Regulatory Developer Products review; EEA member OAuth consent (`r_dma_portability_self_serve`, `r_dma_portability_3rd_party`) | `GET https://api.linkedin.com/rest/memberSnapshotData?q=criteria&domain=...` (`Linkedin-Version` header required), `memberChangelog`, `memberAuthorizations` | `r_dma_portability_self_serve`, `r_dma_portability_3rd_party` | Consenting member's own exported snapshot domains (`PROFILE`, `POSITIONS`, `EDUCATION`, `SKILLS`, `CERTIFICATIONS`, `PROJECTS`, `CONNECTIONS`, `INBOX`, etc.; returns `404` when a domain is empty/uninitialized) | **No** (strictly limited to consenting EEA member's own data export; not an arbitrary lookup API) | `BLOCKED` |

---

## 3. Detailed Program Analysis

### 3.1 Sign In with LinkedIn using OpenID Connect (OIDC)
- **Availability:** Self-serve in the LinkedIn Developer Portal.
- **Protocol & Endpoints:**
  - Discovery: `https://www.linkedin.com/oauth/.well-known/openid-configuration`
  - Authorization: `https://www.linkedin.com/oauth/v2/authorization`
  - Token: `https://www.linkedin.com/oauth/v2/accessToken`
  - UserInfo: `GET https://api.linkedin.com/v2/userinfo` (Bearer token)
  - JWKS: `https://www.linkedin.com/oauth/openid/jwks`
- **Scopes & Fields:** `openid`, `profile`, `email` return only the authenticated user's `sub`, `name`, `given_name`, `family_name`, `picture`, `email`, and `email_verified`.
- **Why it cannot resolve CAP-01:**
  1. It authenticates **only the user actively logging in** via 3-legged OAuth; there is no parameter to pass another person's `username`, `profileUrl`, or `urn`.
  2. It omits `headline`, `about`, `location`, `vanityName` / public URL slug, `urn`, `follower_count`, `connection_count`, `experience`, `education`, `projects`, `certifications`, `languages`, and all 16+ badge/company/school URN fields required for Actor 01 parity.

### 3.2 Profile Details API (`/rest/identityMe`) — Verified on LinkedIn
- **Endpoint:** `GET https://api.linkedin.com/rest/identityMe` with mandatory `LinkedIn-Version` header (e.g., `202510.03`) and `Authorization: Bearer {ACCESS_TOKEN}`.
- **Scopes & Tier Gating:**
  - `r_profile_basicinfo` (Development, Lite, Plus): `id`, `basicInfo.firstName`, `basicInfo.lastName`, `basicInfo.primaryEmailAddress`, `basicInfo.profilePicture`, and third-party redirect `profileUrl` (`https://www.linkedin.com/profile-thirdparty-redirect/...`).
  - `r_most_recent_education` (**Plus Tier only**): `mostRecentEducation` (`schoolName`, `degreeName`, `fieldOfStudy`, `schoolLogo`) — single most recent entry only.
  - `r_primary_current_experience` (**Plus Tier only**): `primaryCurrentPosition` (`title`, `companyName`, `companyPageUrl`, `companyLogo`, `startedOn`) — single current position only.
- **Approval & Policy Barriers:**
  - Plus Tier requires formal LinkedIn Business Development approval and Partner Certification.
  - Developer terms restrict permitted verticals (explicitly prohibiting hiring/employment screening, credit/lending, or KYC/AML compliance).
  - Still operates on **3-legged OAuth member consent** for `/identityMe` — cannot query arbitrary third-party LinkedIn URLs.

### 3.3 Legacy Profile API (`r_liteprofile`, `r_basicprofile`, `/v2/me`)
- Standard consumer apps have been migrated off `r_liteprofile` and `r_emailaddress` onto OIDC.
- `r_basicprofile` (`headline`, `maidenName`, `vanityName`) is restricted to approved partner tracks. LinkedIn documentation and developer portal guidance explicitly state that applications requesting `r_basicprofile` / partner status solely to retrieve `vanityName` or public profile URLs are rejected.

### 3.4 LinkedIn Partner Programs (Talent, Sales, Marketing, Compliance)
- Access to deeper enterprise endpoints requires a formal business partnership, legal agreement, security review, and certification.
- Public onboarding to programs such as the Sales Navigator Application Platform (SNAP) has been heavily restricted/closed.
- Even approved partners are bound by API Terms of Use that prohibit bulk scraping, unauthorized dataset resale, or exposing general arbitrary profile-extraction APIs to unvetted customers on third-party marketplaces like Apify Store.

### 3.5 Digital Markets Act (DMA) Member Data Portability API
- Categorized under **Regulatory Developer Products** to satisfy EU DMA Article 6(9) portability obligations.
- **Scopes:** `r_dma_portability_self_serve` (member exporting own data) and `r_dma_portability_3rd_party` (member authorizing export of their own data to a registered third-party app).
- **Endpoints:** `GET https://api.linkedin.com/rest/memberSnapshotData?q=criteria&domain=<DOMAIN>` (with `Linkedin-Version` header) across domains such as `PROFILE`, `POSITIONS`, `EDUCATION`, `SKILLS`, `CERTIFICATIONS`, `PROJECTS`, `CONNECTIONS`, `INBOX`; plus `memberChangelog` and `memberAuthorizations`.
- **Limitations:**
  1. Requires Regulatory Developer Products review and approval.
  2. Geographically/regulatorily scoped primarily to EEA members porting **their own** account data after explicit 3-legged OAuth consent.
  3. Completely unsuitable for arbitrary third-party profile lookup by URL or slug.

---

## 4. Conclusion for CAP-01

Official LinkedIn APIs confirm **no authorized, self-serve, or commercially redistributable path** exists for arbitrary profile extraction. Even with customer OAuth tokens, official self-serve endpoints return only minimal identity fields for the consenting user (`<= 5` core attributes vs. Actor 01's 6 sections and 28 `basic_info` fields).
