# LinkedIn Profile Scraper (standalone)

A single-file, plug-and-play scraper that pulls structured profile info from
LinkedIn **people** pages. No project dependencies — just `selenium` and a
Chrome you're already logged into.

It drives a browser **you** log into by hand; it never sees or stores your
password. You sign in once, it attaches to that session over Chrome's
remote-debugging port.

```
linkedin_profile_tool/
├── scrape_linkedin_profiles.py   # the scraper (everything is in here)
├── requirements.txt              # selenium
├── profiles.txt                  # your input list (one slug/URL per line)
└── README.md                     # this file
```

---

## 1. Install

```bash
pip install -r requirements.txt      # just selenium
```

Selenium 4.11+ auto-downloads a matching chromedriver the first time it runs, so
there's nothing else to install. You do need Google Chrome itself.

## 2. Start a logged-in debug Chrome

Chrome 136+ won't expose remote debugging on your normal profile, so use a
separate profile directory (your everyday Chrome stays untouched):

**macOS**
```bash
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
    --remote-debugging-port=9222 --user-data-dir="$HOME/chrome-li"
```
**Linux**
```bash
google-chrome --remote-debugging-port=9222 --user-data-dir="$HOME/chrome-li"
```
**Windows (PowerShell)**
```powershell
& "C:\Program Files\Google\Chrome\Application\chrome.exe" `
    --remote-debugging-port=9222 --user-data-dir="$env:USERPROFILE\chrome-li"
```

A Chrome window opens. Go to **linkedin.com and sign in**. Leave it open. You
only have to do this once per profile dir — the login persists.

## 3. List who you want

Edit `profiles.txt` — one person per line, a vanity slug **or** a full URL:

```
satyanadella
https://www.linkedin.com/in/williamhgates/
```

> Open each in the logged-in browser first to confirm the slug points at the
> right person. A wrong slug silently scrapes the wrong account.

## 4. Run

```bash
python scrape_linkedin_profiles.py --file profiles.txt --out linkedin_profiles.json
```

or skip the file and pass people inline:

```bash
python scrape_linkedin_profiles.py --urls "satyanadella,https://www.linkedin.com/in/williamhgates/"
```

Output is a JSON array in `--out` (default `linkedin_profiles.json`), written
after **every** profile. Re-running skips anyone already in the output, so an
interrupted run just resumes — use `--refresh` to re-scrape them.

Each profile object includes the header fields plus `experience`, `education`,
`certifications`, `projects`, `skills`, `languages`, `posts` (recent, best-effort),
`receivedRecommendations`, and `contactInfo` (email / phone / websites / twitter,
only what the person has shared on their Contact-info card).

## 5. Export to Excel (optional)

```bash
python to_excel.py linkedin_profiles.json profiles.xlsx
```

Writes one workbook with a sheet per section (Profile, Contact info, Experience,
Education, Certifications, Projects, Skills, Languages, Recommendations, Posts).
Needs `openpyxl` (in `requirements.txt`).

---

## How the deep fields are collected (and when they come back empty)

LinkedIn's current profile layout is **server-driven and virtualized**: the
below-the-fold cards (experience, education, skills, …) are fetched and mounted
only as they scroll into view, so the scraper slowly scrolls the whole page and
accumulates each card as it appears. Two consequences:

* **Throttling hits these hardest.** When LinkedIn soft-blocks you (too many
  loads too fast), it serves a *stripped* profile shell where these cards never
  load at all — you get the header but empty experience/education/etc. That is a
  throttle, not an empty profile. Slow down, wait ~30–60 min, and retry.
* **"Show all" lists are truncated.** Only the entries shown on the card itself
  are captured. Full Projects / Skills / Languages / Recommendations lists live
  behind "Show all" overlays this layout does not reliably serve to automation;
  the section's true total still appears on the card.

`contactInfo` reflects only what the member chose to share. Treat emails/phones
as personal data: collect only from profiles you're authorized to, and keep
volumes low (see the responsible-use note below).

---

## Options

| Flag | Default | Meaning |
|---|---|---|
| `--file PATH` | `profiles.txt` | input list (slugs/URLs, one per line) |
| `--urls "a,b"` | — | inline slugs/URLs, with or instead of `--file` |
| `--out PATH` | `linkedin_profiles.json` | output JSON array |
| `--port N` | `9222` | Chrome remote-debugging port |
| `--no-details` | off | skip experience + education (header + about only; faster, fewer page loads) |
| `--refresh` | off | re-scrape people already in the output |
| `--min-sleep S` / `--max-sleep S` | `15` / `30` | random gap between people |

---

## Output shape (one object per person)

```json
{
  "id": "ACoAAA-9HoUB_b1F…",
  "entityId": "ACoAAA-9HoUB_b1F…",
  "publicIdentifier": "yeshwanth-chintaginjala-0b152074",
  "linkedinUrl": "https://www.linkedin.com/in/yeshwanth-chintaginjala-0b152074",
  "firstName": "Yeshwanth",
  "lastName": "Chintaginjala",
  "headline": "Software Engineer | Full Stack & AI Engineering | …",
  "pronouns": "He/Him",
  "about": "Software engineer with 8 years of experience …",
  "photo": "https://media.licdn.com/…",
  "verified": false,
  "premium": true,
  "influencer": false,
  "openToWork": false,
  "hiring": false,
  "location": { "linkedinText": "Hyderabad, Telangana, India", "parsed": null },
  "connectionsCount": 500,
  "followerCount": 119044,
  "influenceScore": 0.8471,
  "currentPosition": [ { "companyName": "Microsoft" } ],
  "experience": [
    {
      "position": "Software Engineer II",
      "companyName": "Microsoft",
      "employmentType": "Full-time",
      "duration": "Jun 2022 - Present · 4 yrs 7 mos",
      "location": "",
      "description": "…",
      "endDate": { "text": "Present" }
    }
  ],
  "education": [
    { "schoolName": "Vidya Jyothi Institute Of Technology",
      "degree": "Bachelor of Technology - BTech, Computer Science",
      "period": "2013 – 2017" }
  ],
  "registeredAt": null,
  "receivedRecommendations": [],
  "scrapedAt": "2026-12-15T12:00:00+00:00"
}
```

`influenceScore` is a log-scaled 0–1 reach score from the follower count.

---

## Read this before you trust an empty field

* **Throttling looks like missing data.** LinkedIn serves near-empty pages when
  you hit it too fast — About, experience and education go blank even though the
  profile is fine. That's a soft-block, not absent data. The default 15–30s gap
  and the automatic 120s backoff after 3 empty profiles exist for this. **Don't
  lower the gaps for large lists**, and if a whole run comes back empty, stop,
  wait ~an hour, and let the account cool off.
* **Obfuscated, shifting layout.** LinkedIn uses randomized CSS class names, so
  this reads the stable *text layer* (page title, top-card line order, the
  `/details/` sub-pages) instead of classes. If LinkedIn reshuffles that layout,
  the top-card parse or the experience/education climb may need a small tweak —
  both are short and commented in the script.
* **Fields that aren't on the public page** are left `null` on purpose rather
  than guessed: `registeredAt` (account-creation date), per-skill endorsement
  counts, and `receivedRecommendations`.
* **Use responsibly.** Automated collection is against LinkedIn's Terms of
  Service and can get an account restricted. Scrape only public profiles you're
  authorized to collect, keep volumes low, and prefer the official LinkedIn API
  for anything production.

## Troubleshooting

| Symptom | Fix |
|---|---|
| `Cannot attach to Chrome on port 9222` | The debug Chrome isn't running. Start it (step 2) and leave it open. |
| Every profile "did not render" / blocked | Not logged in, or throttled. Sign in in the debug Chrome; if logged in, wait and slow down. |
| `about` / `experience` / `education` empty but profile loads | Throttling (most common) or that section is genuinely empty/hidden. Slow down and retry later. |
| Wrong person's data | The slug was wrong — open it in the browser and fix `profiles.txt`. |
| `chromedriver` errors | Upgrade selenium (`pip install -U selenium`) so Selenium Manager fetches the right driver. |
