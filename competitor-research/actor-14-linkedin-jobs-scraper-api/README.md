## 🚀 LinkedIn Jobs Scraper Actor

An Linkedin real-time scraper actor fetches real-time job listings on LinkedIn .

### For other LinkedIn actors, check: https://apify.com/apimaestro


## ✨ Key Features

- No account needed:  Don't risk your account security by sharing your cookies and don't get your account restricted or banned!
- Search jobs by keywords
- Filter by location ID (geoId from LinkedIn)
- Filter by workplace type (remote, on-site, hybrid)
- Filter by experience level
- Filter by sorting
- Returns 50 most relevant job listings per search
- Structured output with detailed job information

## Input Parameters

### Required Parameters:
- `keywords` (string): Search keywords for jobs (e.g., "engineer", "product manager")
- `location` (string): Country Name  (e.g, "United States") or City Name or LinkedIn geoId (e.g., "103644278"). If you don't know geoId, do a search on linkedin website with your country and you'll see it on the url as geoId.
   eg: https://www.linkedin.com/jobs/search/?currentJobId=4011051212&f_SB2=4&geoId=103644278

### Optional Parameters:
- `remote` (string): Filter by workplace type
  - `""` (Any)
  - `"onsite"` (On-site)
  - `"remote"` (Remote)
  - `"hybrid"` (Hybrid)

- `experienceLevel` (string): Filter by experience level
  - `""` (Any)
  - `"internship"` (Internship)
  - `"entry"` (Entry Level)
  - `"associate"` (Associate)
  - `"mid_senior"` (Mid-Senior Level)
  - `"director"` (Director)
  - `"executive"` (Executive)

## Output Format

The actor saves results in the following format:

```json
{
    "status": "success",
    "jobsFound": 50,
    "searchParams": {
        "keywords": "engineer",
        "location_id": "103644278"
    },
    "results": [
        {
            "company": "Company Name",
            "company_url": "Company URL",
            "job_title": "Job Title",
            "job_url": "Job URL",
            "location": "Location",
            "remote": "Remote/Hybrid status",
            "posted_at": "Posting date",
            "job_type": "Job type",
            "is_easy_apply": true/false
        }
        // ... more jobs
    ]
}
```

## Usage Examples

1. Basic search for engineering jobs in the United States:
```json
{
    "keywords": "engineer",
    "location_id": "103644278"
}
```

1. Search for remote product manager jobs in the UK:
```json
{
    "keywords": "product manager",
    "location_id": "101165590",
    "remote": "remote"
}
```

1. Search for entry-level marketing jobs in Australia:
```json
{
    "keywords": "marketing",
    "location_id": "101452733",
    "experienceLevel": "entry"
}
```

<br>

---
**Disclaimer:** This Actor is an independent tool and is not affiliated with, endorsed by, or sponsored by LinkedIn Corporation. LinkedIn® is a registered trademark of LinkedIn Corporation. All trademarks are property of their respective owners.
