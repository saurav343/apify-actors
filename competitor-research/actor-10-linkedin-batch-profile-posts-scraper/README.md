## 🚀 LinkedIn Batch Profile Posts Scraper

#### -Scrape In Batch Profile Posts Data
#### -Get Most Recent 100 Posts for each Profile with their related data
#### -Up to 1000 profiles can be scraped on a single run in no time !

### For other LinkedIn actors, check: https://apify.com/apimaestro

## ✨ Key Features

- No account needed:  Don't risk your account security by sharing your cookies and don't get your account restricted or banned!
- Recent posts and activity
- Post content and media
- Reaction counts by type (likes, comments, etc.)
- Post URLs for sharing
- Author details
- Media attachments (images, articles, etc.)
- Pagination support for older posts

## 🔧 Simple Usage

Provide a list of LinkedIn profiles by username or url to get their recent posts and activity. The username is the last part of a LinkedIn profile URL (e.g., 'satyanadella' from linkedin.com/in/satyanadella).


## Output Preview
```json
{
    "posts": [
        {
            "posted_at": "2 months ago",
            "text": "Post content here...",
            "url": "https://www.linkedin.com/posts/...",
            "author": {
                "first_name": "Satya",
                "last_name": "Nadella",
                "headline": "Chairman and CEO at Microsoft",
                "profile_url": "https://www.linkedin.com/in/satyanadella",
                "profile_picture": "https://..."
            },
            "stats": {
                "total_reactions": 2508,
                "likes": 2048,
                "appreciations": 63,
                "empathy": 195,
                "interests": 20,
                "praises": 182,
                "comments": 159,
                "reposts": 159
            },
            "media": {
                "type": "article",
                "url": "https://...",
                "thumbnail": "https://..."
            }
        }
    ],
    "metadata": {
        "pagination_token": "dXJuOmxpOmFj..."
    }
}
```


<br>

---
**Disclaimer:** This Actor is an independent tool and is not affiliated with, endorsed by, or sponsored by LinkedIn Corporation. LinkedIn® is a registered trademark of LinkedIn Corporation. All trademarks are property of their respective owners.
