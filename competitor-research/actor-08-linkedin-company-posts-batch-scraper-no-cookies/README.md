## 🚀 LinkedIn Company Posts Batch Scraper

Extract public posts and activity from multiple LinkedIn companies (up to 1000) in a single run, including post content, reactions, comments count, and media attachments.

### For other LinkedIn actors, check: https://apify.com/apimaestro

## ✨ Key Features

- **Batch Processing**: Extract posts from up to 1000 companies in one run
- **No account needed**: Don't risk your account security by sharing your cookies and don't get your account restricted or banned!
- **Concurrent Requests**: Process multiple companies simultaneously for faster results
- Recent posts and activity for each company
- Post content and media
- Reaction counts by type (likes, comments, etc.)
- Post URLs for sharing
- Media attachments (images, articles, etc.)

## 🔧 Simple Usage

Provide a list of company identifiers (names or LinkedIn URLs) to get their posts.

Examples:
- Using company names: `microsoft`, `google`, `meta`
- Using LinkedIn URLs: `https://www.linkedin.com/company/microsoft/`
- Mix both formats in the same run
- Use comma-separated values: `microsoft, google, meta`

## 📊 Result Limits

Each company can return up to 100 posts. Use the `limit` parameter to control the maximum number of posts per company:

- Default: 100 posts per company
- Minimum: 1 post per company
- Maximum: 100 posts per company

## 🔄 Processing Details

- **Concurrent Processing**: Up to 10 companies processed simultaneously
- **Retry Logic**: Failed requests automatically retry once
- **Order Preservation**: Results maintain the order of your input companies
- **Automatic Deduplication**: Duplicate company names are automatically removed


<br>

---
**Disclaimer:** This Actor is an independent tool and is not affiliated with, endorsed by, or sponsored by LinkedIn Corporation. LinkedIn® is a registered trademark of LinkedIn Corporation. All trademarks are property of their respective owners.
