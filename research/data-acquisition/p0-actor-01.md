# Actor 01 live acquisition decision

**Status `BLOCKED`.** The fixture owner’s controlled-testing authorization covers use of the selector. The acceptance test also needs a permitted source that can resolve the submitted `/in/` URL to the consenting member, read the required fields, and allow the intended display, retention and export. No such connection is configured in this workspace. A URL-only request for the controlled fixture returned HTTP 422 `LIVE_SOURCE_BLOCKED` on loopback. No fixture was submitted to LinkedIn or Apify. Live field accuracy, resource usage and an exported live result remain unmeasured. [Local acceptance probe](../../test-results/p0-portfolio/actor01-url-only.json) · [Fixture registry](../../audit/fixtures/registry.json) · [Previous acquisition research](README.md)

## What the official sources allow

| Source | Fit for this acceptance test |
|---|---|
| LinkedIn OpenID Connect | Returns limited claims for the signed-in member. Its documented response has no `/in/` slug, and its request takes no target URL. The legacy Python OAuth client calls this self-only endpoint and attaches the requested identifier as input metadata. That metadata cannot establish who the response belongs to. [OIDC reference](https://learn.microsoft.com/en-us/linkedin/consumer/integrations/self-serve/sign-in-with-linkedin-v2) |
| Verified on LinkedIn `/identityMe` | A candidate for an app-administrator pilot with member OAuth and `r_profile_basicinfo`. The documented sample uses a third-party redirect link. Validate the member-to-URL binding before using a returned record for a submitted URL. The Development tier provides basic profile information. Recent education and current position require Plus and their own scopes. [Profile Details API](https://learn.microsoft.com/en-us/linkedin/consumer/integrations/verified-on-linkedin/api-reference/identity-me) · [Development tier](https://learn.microsoft.com/en-us/linkedin/consumer/integrations/verified-on-linkedin/guides/quickstart) |
| Approved Profile API or Member Data Portability | Profile API access requires LinkedIn approval. Lookup of another member requires an approved way to obtain that member’s Person ID. Member Data Portability applies to consenting eligible members in the EU, EEA or Switzerland. Both routes require checking use, retention and export rights for this app. [Profile API](https://learn.microsoft.com/en-us/linkedin/shared/integrations/people/profile-api) · [Member portability](https://www.linkedin.com/help/linkedin/answer/a6214075) · [LinkedIn API terms](https://www.linkedin.com/legal/l/api-terms-of-use) |

The available LinkedIn chat connector searches by name and returns widgets. Actor Studio needs a local source that resolves the submitted URL and supplies supported fields with the relevant export rights. LinkedIn restricts automated copying of profile pages under its User Agreement. [LinkedIn User Agreement §8.2](https://www.linkedin.com/legal/user-agreement)

**Minimum feasible alternatives.** For a limited live pilot, use an app with `r_profile_basicinfo` granted, the test member acting as app administrator, member OAuth consent, and permitted handling of the result. Validate the returned profile link or an approved member-to-URL binding against the fixture. For the URL-only experience on a first-party corpus, use a continuously maintained, opt-in profile feed keyed by canonical URL with explicit export rights. That would cover records maintained in the feed. For broader LinkedIn coverage, app approval must cover URL resolution, the target fields and the intended use.

## 8 MiB batch boundary

Studio preflight and the HTTP server enforce an 8,388,608-byte request limit. The core also enforces 8 MiB per output row and 32 MiB per output dataset. Actor 05 returns one result envelope containing the entire batch. The 9,091,823-byte synthetic request was rejected in Studio, and sending its announced length to the local API returned HTTP 413 `REQUEST_TOO_LARGE`. An initial Node `fetch` upload saw a connection reset while sending the oversized body. Two 500-profile requests had zero failures and retained all 1,000 distinct matches. Split by serialized UTF-8 bytes and keep records sharing an identifier together so ambiguity checks stay effective. [Boundary results](../../test-results/p0-portfolio/batch-boundary.json)

## Portfolio exports

The existing Studio export engine generated 120 files from the 20 local HTTP results. Independent Python parsers checked JSON, JSONL, CSV, TSV, XLSX and XML against the corresponding API rows for counts, fields, values, nested structures and applicable cell types. The inputs were synthetic. `npm run verify` passed all 140 existing workspace tests. [Export results](../../test-results/p0-portfolio/export-validation.json) · [Vitest results](../../test-results/vitest.json)

```powershell
node scripts/verify-portfolio-exports.ts
python scripts/parse-portfolio-exports.py
```

## Dependency advisories

The current audit reports eight moderate findings in the Cheerio, Crawlee and Apify dependency chains, with zero high or critical findings. `npm audit fix --dry-run --json` proposed zero compatible changes. Both installed selector packages still require `css-what` 6.x. The suggested major downgrades of Apify or Cheerio would change the supported dependency contracts. These advisories remain open.
