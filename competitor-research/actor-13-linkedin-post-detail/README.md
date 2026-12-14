## 🚀 LinkedIn Posts Data Scraper

Extract detailed information from LinkedIn posts including content, author details, reactions, comments count, and media information.

### For other LinkedIn actors, check: https://apify.com/apimaestro

Each actor is designed to work independently or in combination for advanced use cases.

## 🔧 Simple Usage

Provide one or multiple  LinkedIn post URLs or post IDs to get complete post details. The post URL is the full LinkedIn post URL (e.g., 'https://www.linkedin.com/posts/satyanadella_no-one-becomes-a-clinician-to-do-paperwork-activity-7302346926123798528-jitu'), or you can provide just the post ID (e.g., '7302346926123798528').

## ✨ Key Features

- No account needed:  Don't risk your account security by sharing your cookies and don't get your account restricted or banned!
- Post content and creation date
- Author information
- Engagement statistics (reactions, comments, shares)
- Media content (images, videos)
- Post type and metadata

## Output Preview
```json
{
    "post": {
        "id": "7302346926123798528",
        "url": "https://www.linkedin.com/feed/update/urn:li:activity:7302346926123798528",
        "created_at": {
            "timestamp": 1733574820000,
            "date": "2024-03-15 14:20:20",
            "relative": "3w"
        },
        "text": "Post content text goes here...",
        "type": "video"
    },
    "author": {
        "name": "Author Name",
        "headline": "Author Headline",
        "profile_url": "https://www.linkedin.com/in/author-profile",
        "profile_picture": "https://media.licdn.com/profile-picture-url"
    },
    "media": [
        {
            "type": "video",
            "duration": 65500,
            "thumbnail": "https://media.licdn.com/thumbnail-url"
        }
    ],
    "stats": {
        "total_reactions": 250,
        "reactions": {
            "like": 200,
            "appreciation": 30,
            "empathy": 10,
            "interest": 5,
            "praise": 5,
            "entertainment": 0
        },
        "comments": 45,
        "shares": 12
    }
}
```

<br>

---
**Disclaimer:** This Actor is an independent tool and is not affiliated with, endorsed by, or sponsored by LinkedIn Corporation. LinkedIn® is a registered trademark of LinkedIn Corporation. All trademarks are property of their respective owners.
