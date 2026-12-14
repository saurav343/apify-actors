🚀 LinkedIn Company Posts Scraper
Extract public posts and activity from LinkedIn companies including post content, reactions, comments count, and media attachments.

For other LinkedIn actors, check: https://apify.com/apimaestro
✨ Key Features
No account needed: Don't risk your account security by sharing your cookies and don't get your account restricted or banned!
Recent posts and activity
Post content and media
Reaction counts by type (likes, comments, etc.)
Post URLs for sharing
Media attachments (images, articles, etc.)
🔧 Simple Usage
Simply provide a company identifier (name or LinkedIn URL) to get their .

Examples:

Using company name: google
Using LinkedIn URL: https://www.linkedin.com/company/google/
Pagination Support
Each search request returns up to 100 posts per page.

Page Number is the field used for pagination. It's 1 by default.

Page 1: Returns posts 1-100
Page 2: Returns posts 101-200
Page 3: Returns posts 201-300
And so on...
How to use pagination:
Start with page_number=1 to get the first 100 results
To see the next 100 results, set page_number=2
Continue incrementing the page number to see more results

