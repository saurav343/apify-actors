# Wikidata company enrichment

Actor 02 resolves company URLs and vanity slugs through Wikidata’s [P4264 company identifier](https://www.wikidata.org/wiki/Property:P4264). It also resolves numeric IDs, numeric company URLs, and organization URNs when the active Wikidata statement has a matching [P14756 numeric qualifier](https://www.wikidata.org/wiki/Property:P14756). Actor 04 searches Wikidata labels for the submitted keyword and considers items carrying the company identifier. The normal Actor handlers shape the results. Each returned record includes the source, Wikidata item, retrieval time, and available revision metadata.

## Enable the source

Set `ACTOR_WIKIDATA_CONTACT` to a public project contact URL or email address for Wikimedia’s User-Agent header. To persist the setting, add a line to `.env.local` in the project root. Normal startup through `start.bat`, `npm run start:app`, or `npm run start:local` loads the file. The setting applies to the backend, and Actor users can enter company URLs and keywords as usual.

When both providers are configured for Actor 02, the normal run uses the approved publisher feed for its mapped selectors and Wikidata for the remaining selectors. A mixed result keeps the original input order and provider provenance on each row. A publisher grant that limits display and export still governs runs that request its mapped records. Studio also offers **Wikidata company enrichment** as an explicit source.

```dotenv
ACTOR_WIKIDATA_CONTACT=https://your-project.example/contact
```

The connector makes serial GET requests to the official Query Service and Action API, batches item retrieval, caches recent lookups for five minutes, and pauses when Wikimedia requests a retry delay. These are interactive reads. The connector has no background jobs. [Wikidata access guide](https://www.wikidata.org/wiki/Help:Data_access) · [Wikimedia API etiquette](https://www.mediawiki.org/wiki/API:Etiquette) · [Wikimedia User-Agent policy](https://foundation.wikimedia.org/wiki/Policy:Wikimedia_Foundation_User-Agent_Policy)

## Coverage and limits

- Actor 02 takes up to 1,000 supported identifiers per Wikidata run, processed internally in bounded batches of 50 with deduplication, polite inter-request pacing, and partial-batch failure handling. Exact-case vanity slugs take priority, with a normalized lookup when the exact claim is absent. For a numeric request, both the query result and the retrieved statement must identify the same numeric qualifier. The result carries the matched ID as a string. Missing or ambiguous mappings remain unresolved. Company-name inference falls outside this source’s current scope.
- Actor 04 searches the first 50 Wikidata candidates, then applies the Actor’s local result limit and page. Employee-size filters use a dated employee count when available. LinkedIn location and industry filter IDs are unavailable with this source.
- Available Wikidata fields can include the English or language-neutral company name, English description, official website, founding year, industry names, headquarters name, and a dated employee count. Counts may be historical. LinkedIn follower counts, LinkedIn verification, specialties, funding, and logo files are outside the current mapping.
- Wikidata structured data is CC0 and can be exported. Exports retain source provenance. Data and metadata fetched from Wikidata describe the Wikidata item and its claims. [Wikidata licensing](https://www.wikidata.org/wiki/Wikidata:Licensing)

## Live browser evidence

The numeric lookup retest on port 8787 resolved a bare company ID, then bulk-resolved a numeric company URL and an organization URN. An equivalent vanity URL collapsed to the same company. The batch exported two records in all six formats and identified the registered uncovered company. [Numeric lookup before and after](../test-results/wikidata-numeric-company/verification-summary.json)

The main Actor Studio on port 8787 passed nine acceptance cases with the persistent operator setting. The tests covered an exact URL, previously unseen company URLs and search terms, bulk paste with an unresolved entry, and all six export formats for both Actors. Company names and LinkedIn mappings were cross-checked against 17 Wikidata items. [Main runtime proof](../test-results/wikidata-main/verification-summary.json)

The local Chrome run resolved Microsoft and Apple automatically as Q2283 and Q312, exercised Actor 02’s mixed batch, and found both companies through Actor 04’s name searches. Pashupatastra had no exact P4264 match and returned zero search results. The Detail run exported JSON, JSONL, CSV, TSV, XML, and XLSX. [Live requests and results](../test-results/wikidata-company/studio-live.json) · [Formats checked](../test-results/wikidata-company/verified-formats.json)

Actor 02 returned the reference’s `basic_info` and `stats.employee_count` structures for both examples. Wikidata’s headquarters name is available under `locations.headquarters.address`. The reference’s city, state, country, specialties, and follower count were absent. Actor 04 returned the local Search schema’s name, LinkedIn URL, and available employee count. The preserved Actor 04 reference contains documentation in its output file and provides no parseable result example for a full comparison.

Reproduce with `node Frontend/test/browser-wikidata.ts` after building Studio and setting the backend contact. The harness uses an isolated local Studio with actual requests to Wikimedia.
