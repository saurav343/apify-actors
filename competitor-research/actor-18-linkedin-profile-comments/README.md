# LinkedIn Profile Comments Scraper

Extract public Comments made by Linkedin User. Get structured data including reaction and posts

### For other LinkedIn actors, check: https://apify.com/apimaestro


## ✨ Key Features

- No account needed:  Don't risk your account security by sharing your cookies and don't get your account restricted or banned!
- Recent Comments
- Post content and media
- Reaction counts by type (likes, comments, etc.)
- Post URLs for sharing
- Media attachments (images, articles, etc.)
- Pagination support for older posts

## 🔧 Simple Usage

Provide a LinkedIn profile username to get their recent comments and activity. The username is the last part of a LinkedIn profile URL (e.g., 'satyanadella' from linkedin.com/in/satyanadella).


## Automatic Pagination

Simply set the total number of comments you want the actor to scrape per Profile on `Result Limit Per Profile` field.


## Output Preview
```json
{
    "comments": [
        {
            "posted_at": "2 months ago",
            "text": "Post content here...",
            "url": "https://www.linkedin.com/comments/...",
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
