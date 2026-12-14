# Actor Studio

Actor Studio is the local workspace for 20 independent LinkedIn Actor implementations. Each Actor has its own search parameters or LinkedIn identifiers, processing and output contract. The workspace uses the same-origin local API.

## Start on your laptop or server

```powershell
npm ci
npm run start:app
```

Open [Actor Studio](http://127.0.0.1:8787/) in your browser. Windows users can also run `start.bat` from the project folder. Node.js 24 is required. Set `ACTOR_PORT` to change the port or `ACTOR_HOST` to bind a specific private interface. Keep this unauthenticated service on a trusted network. Use `npm run start:local` when you only need to start the API process.

## Run and export

Select an Actor and choose Form or JSON. Multi-value fields support individual entries, pasted lists and TXT, CSV or JSON imports. TXT takes one value per line, CSV uses the first column, and a JSON import takes an array of strings. Keep large numeric identifiers quoted in all request JSON. Actors with a single-identifier schema can run up to 20 identifiers sequentially through separate requests.

The product target is live acquisition for all 20 Actors from their reference-defined URLs, identifiers, and search filters. End users need no LinkedIn account, token, password, cookies, or source files. Acquisition relies on independently permitted sources. The separate Community Management diagnostic is optional and uses an operator-managed grant for an authorized Page. The product excludes Bright Data, paid third-party data providers, and competitor production backends.

The default mode sends only the Actor's selectors. Operators can configure independent publisher feeds for Actors 01, 02, 05, 06, 13, and 15. Actors 02 and 04 also support optional Wikidata company enrichment. **Authorized source JSON (offline)** and Actor 01's authorized profile HTML are available for optional offline processing. [Publisher feed specification](docs/independent-publisher-feed.md) · [Wikidata company enrichment](docs/wikidata-company.md) · [Acquisition evidence](research/data-acquisition/linkedin-capability-access.md)

Table and JSON views show the Actor's returned rows. Use Fields to select, rename, reorder or flatten columns, then choose filtered, selected or all rows. Download JSON, JSONL, CSV, TSV, XLSX or XML, or copy the selected text format. Excel can move nested arrays and objects into separate worksheets. Exports use the current result without executing the Actor again.

Run History retains up to 20 results and their execution summaries in the current browser's local storage database. Drafts are kept per Actor during the current page session. Clear history from the Run History view.

## API

| Request | Result |
|---|---|
| `GET /health` | Service health |
| `GET /api/actors` | Available Actor IDs, supported source modes, and live acquisition status |
| `GET /api/actors/{id}` | Input schema and result item schema for one Actor |
| `POST /api/actors/{id}/run` | JSON response with Actor ID, source, duration, row count, and rows |
| `POST /api/actors/{id}/run?format=jsonl` | One result item per line |
| `POST /api/actors/{id}/run?format=csv` | CSV download with nested values serialized as JSON cells |

Use `Content-Type: application/json` for run requests. CSV leaves missing and null cells blank. Use JSON or JSON Lines when the distinction matters. Formula-like strings are escaped in CSV.

Save this synthetic example as `input.json` to try profile batch lookup.

```json
{
  "usernames": ["example-member"],
  "sourceData": {
    "profiles": [
      { "basic_info": { "public_identifier": "example-member", "headline": "Engineer" } }
    ]
  }
}
```

```powershell
curl.exe -H "Content-Type: application/json" --data-binary "@input.json" http://127.0.0.1:8787/api/actors/05-profile-batch/run
```

## Source records

| Collection | Fields used by the family |
|---|---|
| `profiles` | Profile slug, URL or URN in `basic_info` and the supplied experience, education, projects and other sections |
| `companies` | Company name, slug, URL or ID and the available company attributes and filter values |
| `employees` | Company reference, member identity, and job title. Actor 07 also accepts a `companies` collection for ID and URL matching |
| `posts` | Post ID or URL and the authorized owner, timestamps, content and engagement fields |
| `jobs` | Job ID or URL, job details, employer, and the fields required by any selected filters |
| `reactions`, `comments`, `reshares` | Post or member references, event details, and parent comment IDs where applicable |

Use strings for long identifiers. The backend accepts up to 8 MiB of request JSON, with additional selector and result limits enforced by each Actor. In Actor Studio, Profile Batch handles up to 32 MiB of combined input by splitting oversized requests automatically. Shared profile aliases stay together and results merge into one batch. Other Actors accept bounded requests. Actor 01 also reads supplied profile HTML through `sourceHtml`. Missing source collections return a structured error. Live LinkedIn acquisition remains blocked pending a permitted source. [Batch and live source evidence](audit/batch-automation.md)

## Verification

```powershell
npm run verify
npm run test:coverage
npm run test:studio:browser
npm run build
npm run verify:standalone
```

The browser check uses installed Google Chrome and saves screenshots, synthetic downloads and its report under `test-results/actor-studio`. [Profile and cross-Actor audit](audit/profile-verification.md) · [Actor Studio verification](docs/actor-studio.tdd.md) · [Backend verification](docs/local-backend.tdd.md) · [Release manifest](release-manifest.json) · [Actor implementations](actors) · [Existing Python Actor](actor01-profile/README.md)
