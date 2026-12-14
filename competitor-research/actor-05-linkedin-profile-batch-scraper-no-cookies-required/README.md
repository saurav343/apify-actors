## 🚀 LinkedIn Profile Batch Detail Scraper (No Cookies Required)

Extract detailed information from multiple LinkedIn profiles simultaneously including work experience, education history and location details.

### For other LinkedIn actors, check: https://apify.com/apimaestro

## ✨ Key Features

- Process multiple profiles in one run (up to 1000 profiles)
- Basic profile information
- Work experience history
- Education details
- Languages and certifications
- Location information
- Company details
- Batch status tracking

## Input Parameters

The actor accepts the following input:

- `usernames` (array of strings, required): List of LinkedIn profile usernames or full profile URLs to process. For example:
  ```json
  {
    "usernames": [
      "neal-mohan",                                    // Username only
      "https://www.linkedin.com/in/williamhgates/",   // Full URL
      "linkedin.com/in/jenhsunhuang"                 // URL without https://
    ]
  }

  
Each username should be the last part of a LinkedIn profile URL (e.g., 'neal-mohan' from linkedin.com/in/neal-mohan).

## Output Format

The actor outputs results in the following format:

```json
{
    "results": {
        "neal-mohan": {
            "basic_info": {
                "location": {
                    "country": "United States",
                    "city": "San Francisco",
                    "full": "San Francisco Bay Area"
                }
            },
            "experience": [
                {
                    "title": "CEO",
                    "company": "YouTube",
                    "duration": "2023 - Present"
                }
            ],
            "education": [
                {
                    "school": "Stanford University",
                    "degree": "Electrical Engineering"
                }
            ]
        }
    },
    "failedUsernames": [],
    "totalProcessed": 1,
    "totalFailed": 0
}
```

## Usage Examples

1. Basic batch request:
```json
{
    "usernames": ["neal-mohan", "jenhsunhuang"]
}
```

2. Maximum batch (100 profiles):
```json
{
    "usernames": [
        "profile1",
        "profile2",
        ...
        "profile500"
    ]
}
```

## Limitations

- Maximum 1000 profiles per batch


<br>

---
**Disclaimer:** This Actor is an independent tool and is not affiliated with, endorsed by, or sponsored by LinkedIn Corporation. LinkedIn® is a registered trademark of LinkedIn Corporation. All trademarks are property of their respective owners.
