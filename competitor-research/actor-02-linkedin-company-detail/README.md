## 🚀 LinkedIn Company Detail Scraper

Extract detailed information from LinkedIn company pages including company overview, employee count, locations, and industry details.

### For other LinkedIn actors, check: https://apify.com/apimaestro


## 🔧 Simple Usage

Provide a company identifier (name or LinkedIn URL) to get complete company details. For example:
- Using company name: `google`
- Using LinkedIn URL: `https://www.linkedin.com/company/google/`
- Using company Id: `1035`
## ✨ Key Features

- No account needed:  Don't risk your account security by sharing your cookies and don't get your account restricted or banned!- Basic company information
- Employee count and statistics
- Company locations
- Industry details
- Media (logo, cover images)
- Company specialties
- Funding information (if available)
- Verification status


## 📦 Batch Processing

Process multiple companies at once by providing an array of identifiers:
json{
  "identifier": [
    "google",
    "microsoft",
    "amazon"
  ]
}
You can process up to **1000 companies** in a single batch.



## Output Preview
```json
{
    "basic_info": {
        "name": "Google",
        "description": "...",
        "website": "https://www.google.com",
        "industries": ["Technology", "Information Services"],
        "specialties": ["Search", "Cloud Computing", "AI"]
    },
    "stats": {
        "employee_count": 156789,
        "follower_count": 123456
    },
    "locations": {
        "headquarters": {
            "country": "United States",
            "city": "Mountain View",
            "state": "California"
        }
    }
}
```


<br>

---
**Disclaimer:** This Actor is an independent tool and is not affiliated with, endorsed by, or sponsored by LinkedIn Corporation. LinkedIn® is a registered trademark of LinkedIn Corporation. All trademarks are property of their respective owners.
