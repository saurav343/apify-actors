# Independent publisher feeds

An operator can connect a publisher’s authorized dataset to Actor Studio. Users run the existing Actors with their usual LinkedIn URLs or identifiers. The server retrieves the dataset, matches the identifiers against an approved mapping, and passes the publisher’s fields through the existing Actor. Studio and permitted exports identify the origin as `independent_publisher`.

## What the publisher must provide

1. A stable HTTPS endpoint that returns UTF-8 `application/json` to a plain GET. The URL must work without a bearer token, API key, cookies, login, redirects, or signed query parameters. The application sends `Accept: application/json` and no user identifiers. Each retrieval has a 12-second timeout and a 4 MiB decoded body limit.
2. A written grant or license that names the data, permits automated retrieval and display in Actor Studio, and specifies whether local run history and structured exports are allowed. Provide a stable HTTPS URL for the grant and the publisher contact for corrections and withdrawal. For personal data, the grant must cover the specific people, fields, and intended use. Use an endpoint whose response contains only records covered by that grant. The operator reviews the grant before enabling the feed.
3. A crosswalk from a stable publisher record ID to the LinkedIn URL for the same person, company, post, or job. The publisher must be able to substantiate that identity match. A similar name, title, or description is insufficient. Keep opaque IDs and LinkedIn numeric IDs as strings.
4. A current snapshot with the envelope below. `datasetId` and `publisherId` use 1–128 ASCII letters, digits, periods, underscores, colons, or hyphens, starting with a letter or digit. IDs are unique within the snapshot. `publishedAt` is the UTC snapshot publication time to seconds or milliseconds, ending in `Z`. The server rejects future timestamps, stale snapshots, unapproved mappings, conflicting identities, and duplicate IDs. Publish a complete snapshot of up to 1,000 approved records. Remove withdrawn records from future snapshots and tell the operator how to handle previously retained copies.

Illustrative wire format with placeholder data

```json
{
  "version": 1,
  "datasetId": "employer-jobs",
  "publishedAt": "2026-12-13T09:00:00Z",
  "records": [
    {
      "publisherId": "ATS-123",
      "linkedinUrl": "https://www.linkedin.com/jobs/view/1234567890/",
      "fields": {
        "job_info": { "title": "Example role", "location": "Example city" },
        "company_info": { "name": "Example employer" }
      }
    }
  ]
}
```

Use the publication timestamp of the actual snapshot. The freshness check measures the age of the publisher’s snapshot. During acceptance, verify the accuracy and currency of individual records separately against publisher evidence.

## Supported dataset fields

| Actors | LinkedIn mapping URL | Minimum record | Additional fields accepted when supplied |
| --- | --- | --- | --- |
| 01 Profile Details, 05 Profile Batch, 06 Profile Full Sections | `/in/{username}/` | `basic_info` with `fullname`, `first_name`, or `last_name` | Headline, about, current company, locale, photos, location, experience, education, projects, certifications, languages, skills, recommendations, honors, and localized sections |
| 02 Company Details | `/company/{slug}/` | `basic_info.name` | Description, website, industry, specialities, size, type, imagery, locations, funding, employee and follower counts when substantiated by the publisher |
| 13 Post Details | `/posts/{slug}` containing the post ID, or `/feed/update/{post-urn}/` | `text` | Type, creation timestamp, author, article, document, and media |
| 15 Job Details | `/jobs/view/{job-id}/` | `job_info.title` | Job description, location, employment status, experience level, posting time, workplace, remote status, employer details, and salary |

The Actor’s usual input rules and batch limits still apply. Use the resolved LinkedIn post URL or the post ID for shortened post links. Each configured feed serves one record kind. The same profile feed can serve Actors 01, 05, and 06. Each Actor uses at most one configured feed. Search, activity histories, employer rosters, job application metrics, engagement, and reshare acquisition require additional source contracts and evidence.

## Configure the local backend

Save a UTF-8 JSON file outside the repository. Use `retain` and `export` values supported by the publisher grant. Actor Studio enables exports and run history only when both are `true`. Use approved canonical LinkedIn URLs without tracking parameters. Include one mapping for every record the endpoint can return.

```json
[
  {
    "datasetId": "employer-jobs",
    "publisher": "Example employer",
    "endpoint": "https://publisher.example/actor-studio/jobs.json",
    "maxAgeSeconds": 86400,
    "actors": ["15-job-detail"],
    "permissions": {
      "acquire": true,
      "display": true,
      "retain": false,
      "export": false,
      "evidenceUrl": "https://publisher.example/permissions/actor-studio"
    },
    "mappings": [
      { "publisherId": "ATS-123", "linkedinUrl": "https://www.linkedin.com/jobs/view/1234567890/" }
    ]
  }
]
```

The filename is configured in the server environment. Start the local app from the project root with the existing backend stopped if it is using port 8787.

```powershell
$env:ACTOR_PUBLISHER_FEEDS_FILE = 'C:\path\to\approved-publisher-feeds.json'
npm run start:app
```

Open [Actor Studio](http://127.0.0.1:8787/), select the configured Actor, submit a mapped URL, and inspect the fields and `source_provenance`. Use a second approved record for the batch check. Compare the results with the publisher’s evidence and the Actor’s mapped output reference. If the grant allows retention and export, download and check JSON, JSONL, CSV, TSV, XLSX, and XML. Record the source URL, publication and retrieval times, identity evidence, verified fields, missing fields, and export results before changing the live status.
