## 🚀 LinkedIn Profile Reactions Scraper

Extract public Reactions made by Linkedin User. Get structured data including articles and posts

### For other LinkedIn actors, check: https://apify.com/apimaestro

## ✨ Key Features

- No account needed:  Don't risk your account security by sharing your cookies and don't get your account restricted or banned!
- Recent Reactions
- Post content and media
- Reaction counts by type (likes, comments, etc.)
- Post URLs for sharing
- Media attachments (images, articles, etc.)
- Pagination support for older posts

## 🔧 Simple Usage

Provide a single or multiple LinkedIn profile usernames to get their recent reactions and activities. The username is the last part of a LinkedIn profile URL (e.g., 'satyanadella' from linkedin.com/in/satyanadella).

## 📊 Result Limits

Each profile can return up to 3000 reactions. Use the `limit` parameter to control the maximum number of reactions per profile:

- Default: 100 reactions per profile
- Minimum: 1 reaction per profile
- Maximum: 100 reactions per profile

## Output Preview
```json
{
        },
        "reactions": [
            {
                "action": "...",
                "text": "...",
                "author": {
                    "firstName": "...",
                    "lastName": "..",
                    "headline": "...",
                    "profile_url": "...":,
                    "profile_picture": "..."
                },
                "post_stats": {
                    "totalReactionCount": 1177,
                    "like": 884,
                    "appreciation": 3,
                    "empathy": 103,
                    "interest": 22,
                    "praise": 165,
                    "comments": 54,
                    "reposts": 61
                },
                "timestamps": {
                    "relative": "5d"
                },
        ],
    "metadata": {
        "pagination_token": "dXJuOmxpOmFj..."
    }
}
```


<br>

---
**Disclaimer:** This Actor is an independent tool and is not affiliated with, endorsed by, or sponsored by LinkedIn Corporation. LinkedIn® is a registered trademark of LinkedIn Corporation. All trademarks are property of their respective owners.
