#!/usr/bin/env python3
r"""
Standalone LinkedIn profile scraper — plug and play, no project dependencies.

Give it a list of LinkedIn people (slugs or full /in/ URLs) and it returns one
structured JSON object per profile: name, headline, about, location, follower /
connection counts, current position, and full experience + education.

It drives a Chrome you are ALREADY logged into — it never asks for or stores
credentials. You log in by hand once; the scraper attaches to that session over
Chrome's remote-debugging port.

────────────────────────────────────────────────────────────────────────────
QUICK START
────────────────────────────────────────────────────────────────────────────
1. Install the one dependency:
       pip install selenium

2. Launch a DEDICATED Chrome with remote debugging and log into LinkedIn in it
   (Chrome 136+ refuses remote debugging on your normal profile, so this uses a
   separate profile dir — your everyday Chrome is untouched):

       # macOS
       "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
           --remote-debugging-port=9222 --user-data-dir="$HOME/chrome-li"

       # Linux
       google-chrome --remote-debugging-port=9222 --user-data-dir="$HOME/chrome-li"

       # Windows (PowerShell)
       & "C:\Program Files\Google\Chrome\Application\chrome.exe" `
           --remote-debugging-port=9222 --user-data-dir="$env:USERPROFILE\chrome-li"

   A Chrome window opens. Go to linkedin.com and sign in. Leave it open.

3. Put the people you want in profiles.txt (one slug or URL per line), then run:

       python scrape_linkedin_profiles.py --file profiles.txt --out profiles.json

   or pass them inline:

       python scrape_linkedin_profiles.py --urls "satyanadella,https://www.linkedin.com/in/williamhgates/"

Output is a JSON array in --out (default linkedin_profiles.json). Re-running
skips people already in the output file (use --refresh to re-scrape them), so an
interrupted run resumes where it stopped.

────────────────────────────────────────────────────────────────────────────
NOTES / LIMITS (read these — they explain empty fields)
────────────────────────────────────────────────────────────────────────────
* LinkedIn's live site uses obfuscated, frequently-changing CSS class names, so
  this reads the STABLE text layer (page title, top-card line order, the
  /details/ sub-pages) rather than brittle classes. If LinkedIn reshuffles that
  layout, the top-card parse or the experience/education climb may need a touch-
  up; everything is small and commented.
* LinkedIn THROTTLES aggressively. Hit it too fast and it serves near-empty
  pages (missing About / experience / education) — that looks like missing data
  but is a soft-block. The default 15–30s gap between people and the backoff on
  repeated empties are there for this reason. Don't lower them for big lists.
* A few fields the commercial LinkedIn APIs return simply are NOT in the public
  page and are left null rather than guessed: registeredAt (account-creation
  date), per-skill endorsement counts, received recommendations.
"""

import argparse
import json
import logging
import math
import os
import random
import re
import time
from datetime import datetime, timezone
from typing import Dict, List, Optional
from urllib.parse import urlparse

from selenium import webdriver
from selenium.webdriver.chrome.options import Options

logger = logging.getLogger("linkedin")

# List sections, collected from their dedicated /in/<slug>/details/<kind>/ page.
# Each entry on those pages is a [componentkey^="entity-collection-item"] node.
# The detail pages serve the COMPLETE list (not the 2-3 the main profile card
# shows), and—unlike the main profile—they reliably render once the tab is
# focus-emulated, so we use them as the source of truth for these sections.
# (url-kind, schema-name)
DETAIL_KINDS = [
    ("experience",     "experience"),
    ("education",      "education"),
    ("certifications", "certifications"),
    ("projects",       "projects"),
    ("skills",         "skills"),
    ("languages",      "languages"),
]

_MEMBER_URN_RE = re.compile(r"urn:li:fsd_profile:(ACoAA[A-Za-z0-9_-]+)")
_PRONOUN_RE    = re.compile(r"^\(?(he|she|they)\s*/\s*(him|her|them)", re.I)
_YEAR_RE       = re.compile(r"\b(19|20)\d{2}\b")
_NOISE_RE = re.compile(
    r"(helped me get this job|^·$|^\d[\d,]*\s*(·|followers|connections)|"
    r"^(Follow|Message|More|Connect|Contact info|Present)$|"
    r"\d+\s+(comments?|reactions?))",
    re.I,
)


# ── Pure parsing helpers ──────────────────────────────────────────────────────

def parse_count(raw: Optional[str]) -> Optional[int]:
    """'1,234 followers' / '500+ connections' / '1.2K followers' -> int."""
    if not raw:
        return None
    m = re.search(r"([\d,.]+)\s*([KMB]?)\+?", raw.replace("\u202f", ""))
    if not m:
        return None
    try:
        val = float(m.group(1).replace(",", ""))
    except ValueError:
        return None
    mult = {"K": 1e3, "M": 1e6, "B": 1e9}.get(m.group(2).upper(), 1)
    return int(val * mult)


def split_name(full: Optional[str]) -> Dict[str, str]:
    full = (full or "").strip()
    if not full:
        return {"firstName": "", "lastName": ""}
    parts = full.split(None, 1)
    return {"firstName": parts[0], "lastName": parts[1] if len(parts) > 1 else ""}


def member_urn_from_source(page_source: Optional[str]) -> Optional[str]:
    """Recover the ACoAA… member id from the page's embedded bootstrap JSON."""
    if not page_source:
        return None
    m = _MEMBER_URN_RE.search(page_source)
    return m.group(1) if m else None


def public_identifier(value: Optional[str]) -> str:
    """A full /in/ URL or a bare slug -> the slug."""
    if not value:
        return ""
    value = value.strip()
    if "/" not in value and "." not in value:
        return value.lstrip("@")
    parts = urlparse(value if "//" in value else "https://" + value).path.strip("/").split("/")
    if len(parts) >= 2 and parts[0] in ("in", "pub"):
        return parts[1]
    return parts[-1] if parts and parts[0] else value


def influence_score(followers: Optional[int], ceiling: int = 5_000_000) -> float:
    """
    Log-scaled 0–1 reach score. Log-scaled because follower counts are heavy-
    tailed: 1k→10k matters far more than 1.00M→1.01M.
    """
    if not followers or followers <= 0:
        return 0.0
    score = math.log10(followers + 1) / math.log10(ceiling + 1)
    return round(min(max(score, 0.0), 1.0), 4)


def _clean_lines(text: str) -> List[str]:
    """innerText -> stripped non-empty lines, dropping consecutive duplicates
    (LinkedIn renders an a11y copy of many labels)."""
    out: List[str] = []
    for raw in (text or "").split("\n"):
        line = raw.strip()
        if line and (not out or out[-1] != line):
            out.append(line)
    return out


def parse_top_card(top_card_text: str, title_name: str = "") -> Dict:
    """
    Parse the top-card innerText. Line order is stable:
        Name / [pronouns] / headline / location / · / Contact info /
        current-company / … / N followers / · / 500+ / connections
    """
    lines = _clean_lines(top_card_text)
    res = {"name": title_name or (lines[0] if lines else ""),
           "headline": "", "location": "", "currentCompany": "", "pronouns": ""}
    if not lines:
        return res

    idx = 1
    if idx < len(lines) and _PRONOUN_RE.match(lines[idx]):
        res["pronouns"] = lines[idx]
        idx += 1
    if idx < len(lines):
        res["headline"] = lines[idx]

    try:
        ci = next(i for i, l in enumerate(lines) if l.lower() == "contact info")
        j = ci - 1
        while j > idx and lines[j] == "·":
            j -= 1
        if j > idx:
            res["location"] = lines[j]
        # The old layout put the current company right after "Contact info".
        # The current layout puts action buttons / status / a repeated location
        # there instead and carries the company only in Experience, so skip
        # pure numbers, UI labels, and location-style lines rather than grabbing
        # one of those as a bogus company.
        _ui = {"connect", "message", "more", "follow", "following", "pending",
               "open to work", "show details", "contact info", "activity",
               "connections", "followers"}
        for l in lines[ci + 1:]:
            low = l.lower()
            if (l != "·" and "follower" not in low and "connection" not in low
                    and not l.isdigit() and low not in _ui and "|" not in l):
                res["currentCompany"] = l
                break
    except StopIteration:
        if idx + 1 < len(lines):
            res["location"] = lines[idx + 1]
    return res


def _is_location(line: str) -> bool:
    if not line or len(line) > 60 or _NOISE_RE.search(line):
        return False
    if line.endswith((".", "!", "?")):
        return False
    return ("," in line or "Area" in line or "Remote" in line
            or "On-site" in line or "Hybrid" in line or line.isupper())


def parse_experience_entity(lines: List[str]) -> Dict:
    """[position, 'Company · Type', 'dates · dur', location?, desc…] -> dict."""
    lines = [l for l in lines if l]
    position = lines[0] if lines else ""
    company, emp_type = "", ""
    if len(lines) > 1:
        bits = [b.strip() for b in lines[1].split("·")]
        company = bits[0]
        if len(bits) > 1:
            emp_type = bits[1]
    duration = lines[2] if len(lines) > 2 else ""
    location = ""
    rest = lines[3:]
    if rest and _is_location(rest[0]):
        location = rest[0]
        rest = rest[1:]
    # A trailing skills footer ("React.js and WordPress", "npm, HTML5 and +2
    # skills") renders as the last line with no sentence punctuation — split it
    # off the description rather than letting it pollute the text.
    skills = ""
    if rest and len(rest[-1]) < 70 and not rest[-1].rstrip().endswith((".", "!", "?")) \
            and (" and " in rest[-1] or _SKILLLINE_RE.search(rest[-1])):
        skills = rest[-1].strip()
        rest = rest[:-1]
    desc = "\n".join(l for l in rest if not _NOISE_RE.search(l)).strip()
    desc = re.sub(r"\s*…?\s*see more\s*$", "", desc).strip()
    return {
        "position": position, "companyName": company, "employmentType": emp_type,
        "duration": duration, "location": location, "description": desc,
        "skills": skills,
        "endDate": {"text": "Present"} if "present" in duration.lower() else {},
    }


def parse_education_entity(lines: List[str]) -> Dict:
    """[school, 'Degree, Field', '2013 – 2017', grade?, …] -> dict."""
    lines = [l for l in lines if l]
    school = lines[0] if lines else ""
    degree = lines[1] if len(lines) > 1 and not _YEAR_RE.search(lines[1]) else ""
    period = next((l for l in lines[1:] if _YEAR_RE.search(l)), "")
    return {"schoolName": school, "degree": degree, "period": period}


_SKILLLINE_RE = re.compile(r"\b(skill|skills)\b", re.I)


def parse_certification_entity(lines: List[str]) -> Dict:
    """[name, issuer, 'Issued Jan 2017'(, 'Credential ID …')] -> dict."""
    lines = [l for l in lines if l]
    name = lines[0] if lines else ""
    issuer = lines[1] if len(lines) > 1 and "issued" not in lines[1].lower() else ""
    issued = next((l.split("Issued", 1)[-1].strip()
                   for l in lines if l.lower().startswith("issued")), "")
    credential = next((l for l in lines if l.lower().startswith("credential")), "")
    return {"name": name, "issuer": issuer, "issued": issued, "credential": credential}


def parse_project_entity(lines: List[str]) -> Dict:
    """[name, desc lines…, 'npm, HTML5 and +2 skills'?] -> dict."""
    lines = [l for l in lines if l]
    name = lines[0] if lines else ""
    rest = lines[1:]
    skills = ""
    if rest and _SKILLLINE_RE.search(rest[-1]) and "and" in rest[-1].lower():
        skills = rest[-1]
        rest = rest[:-1]
    desc = "\n".join(l for l in rest if not _NOISE_RE.search(l)).strip()
    desc = re.sub(r"\s*…?\s*more\s*$", "", desc).strip()
    return {"name": name, "description": desc, "skills": skills}


def parse_skill_entity(lines: List[str]) -> Dict:
    """[skillName, context lines…, 'N endorsements'?] -> dict."""
    lines = [l for l in lines if l]
    name = lines[0] if lines else ""
    endorsements = None
    context = []
    for l in lines[1:]:
        m = re.match(r"(\d[\d,]*)\s+endorsement", l, re.I)
        if m:
            endorsements = int(m.group(1).replace(",", ""))
        elif re.match(r"show all .*detail", l, re.I):
            continue
        elif not _NOISE_RE.search(l):
            context.append(l)
    return {"name": name, "context": "; ".join(context), "endorsements": endorsements}


def parse_language_entity(lines: List[str]) -> Dict:
    """[language, 'Native or bilingual proficiency'?] -> dict."""
    lines = [l for l in lines if l]
    return {"name": lines[0] if lines else "",
            "proficiency": lines[1] if len(lines) > 1 else ""}


_SECTION_PARSERS = {
    "experience":     parse_experience_entity,
    "education":      parse_education_entity,
    "certifications": parse_certification_entity,
    "projects":       parse_project_entity,
    "skills":         parse_skill_entity,
    "languages":      parse_language_entity,
}


# ── Driver / blocking ─────────────────────────────────────────────────────────

def setup_driver(port: int = 9222) -> webdriver.Chrome:
    options = Options()
    options.add_experimental_option("debuggerAddress", f"127.0.0.1:{port}")
    driver = webdriver.Chrome(options=options)
    # The tab we attach to is usually backgrounded: document.visibilityState is
    # 'hidden' and the page is not focused. LinkedIn's current layout defers
    # fetching the profile's lazy cards (experience, education, certifications,
    # skills, …) until the tab is visible and focused, so without this you get
    # only the header + activity feed and every deep section comes back empty.
    # Emulate focus and give the tab a real (tall) viewport so an Intersection
    # Observer actually sees the section sentinels and loads them.
    try:
        driver.execute_cdp_cmd("Emulation.setFocusEmulationEnabled", {"enabled": True})
        driver.execute_cdp_cmd("Emulation.setDeviceMetricsOverride",
                               {"width": 1366, "height": 1800,
                                "deviceScaleFactor": 1, "mobile": False})
    except Exception as exc:
        logger.warning("could not enable focus/viewport emulation: %s", exc)
    return driver


def _activate(driver: webdriver.Chrome) -> None:
    """Bring the attached tab to the foreground (best-effort)."""
    try:
        driver.execute_cdp_cmd("Page.bringToFront", {})
    except Exception:
        pass


def is_blocked(driver: webdriver.Chrome) -> bool:
    try:
        url = (driver.current_url or "").lower()
        if "/checkpoint/" in url or "/authwall" in url or "/login" in url:
            return True
        # Match the VISIBLE page text, not raw page_source: LinkedIn ships these
        # phrases inside its JS bundle on normal pages, so scanning page_source
        # false-positives on every profile. A genuine challenge shows them on-page.
        try:
            visible = (driver.find_element("tag name", "body").text or "").lower()
        except Exception:
            visible = ""
        return any(m in visible for m in (
            "please verify", "unusual activity", "security verification"))
    except Exception:
        return True


def _settle(driver: webdriver.Chrome, scrolls: int = 4, pause: float = 0.7) -> None:
    for _ in range(scrolls):
        driver.execute_script("window.scrollBy(0, 800)")
        time.sleep(pause)
    driver.execute_script("window.scrollTo(0, 0)")
    time.sleep(0.4)


# ── Extraction ────────────────────────────────────────────────────────────────

def extract_profile_dom(driver: webdriver.Chrome) -> Dict:
    """Read header-level fields from the loaded main profile page."""
    try:
        raw = driver.execute_script(r"""
        const out = {};
        out.title = document.title || "";

        // Top card: prefer the dedicated top-card container (the current
        // server-driven layout tags it with an id containing "Topcard"), then
        // the card holding the "followers" line (older layout), then the first
        // main section. Seeding off "followers" alone is wrong on layouts that
        // render the follower count in the Activity section, not the top card.
        let card = document.querySelector('main [id*="Topcard"], main [id*="topcard"]');
        if (!card) {
            let fNode = null;
            document.querySelectorAll('main *').forEach(e => {
                if (!fNode && e.children.length === 0 && /\bfollowers\b/i.test(e.innerText || '')) fNode = e;
            });
            card = fNode ? (fNode.closest('section') || fNode.parentElement) : document.querySelector('main section');
        }
        const topText = card ? (card.innerText || "") : (document.body.innerText || "");
        out.topCardText = topText.slice(0, 2000);

        // Counts may sit outside the top card (e.g. in Activity), so read them
        // from the whole main region rather than only the top card's text.
        const mainText = (document.querySelector('main') || document.body).innerText || "";
        const grab = (re) => { const m = mainText.match(re); return m ? m[0] : ""; };
        out.followersRaw   = grab(/[\d.,]+\s*followers/i);
        out.connectionsRaw = grab(/[\d.,]+\+?\s*connections/i);

        // About: h2 section first; fall back to slicing the About block out of
        // main's text (the live build sometimes drops the About heading element).
        let about = "";
        document.querySelectorAll('main section').forEach(sec => {
            if (about) return;
            const h = sec.querySelector('h2');
            if (h && /^about\b/i.test((h.innerText || '').trim())
                  && (sec.innerText || '').trim().length > 20) {
                about = (sec.innerText || '').replace(/^about\s*/i, '').trim();
            }
        });
        if (!about) {
            const full = (document.querySelector('main') || document.body).innerText || "";
            const m = full.match(/\nAbout\n+([\s\S]*?)\n+(Activity|Featured|Experience|Education|Licenses|Skills|Interests|Recommendations|People you may know|Highlights)\b/);
            if (m) about = m[1].trim();
        }
        out.about = about.replace(/\s*…?\s*see more\s*$/i, '').trim().slice(0, 5000);

        // Photo: first large media.licdn image in main.
        let photo = "";
        for (const im of document.querySelectorAll('main img')) {
            const src = im.getAttribute('src') || "";
            if (src.includes('media.licdn.com') && (im.width > 100 || /profile-displayphoto|profile-photo/.test(src))) { photo = src; break; }
        }
        out.photo = photo;

        const body = (document.body.innerText || "").toLowerCase();
        out.verified   = !!document.querySelector('[data-test-icon="verified-medium"], svg[aria-label*="Verified"]');
        out.premium    = !!document.querySelector('[data-test-icon="linkedin-bug-gold"], svg[aria-label*="Premium"]');
        out.influencer = !!document.querySelector('[data-test-icon*="influencer"]');
        out.openToWork = body.includes('open to work');
        out.hiring     = body.includes("i'm hiring") || body.includes('is hiring');
        return out;
        """)
    except Exception as exc:
        logger.error("  profile header extraction failed: %s", exc)
        return {}

    raw["linkedinUrl"] = (driver.current_url or "").split("?")[0].rstrip("/")
    try:
        raw["entityId"] = member_urn_from_source(driver.page_source)
    except Exception:
        raw["entityId"] = None
    return raw


_ENTITY_JS = r"""
    const main = document.querySelector('main') || document.body;
    const out = [], seen = new Set();
    main.querySelectorAll('[componentkey^="entity-collection-item"]').forEach(it => {
        // skip a nested entity (take the outermost card only)
        if (it.parentElement && it.parentElement.closest('[componentkey^="entity-collection-item"]')) return;
        const key = it.getAttribute('componentkey');
        if (seen.has(key)) return;
        seen.add(key);
        const lines = (it.innerText || '').split('\n').map(x => x.trim()).filter(Boolean);
        if (lines.length) out.push(lines);
    });
    return out;
"""


def harvest_detail(driver: webdriver.Chrome, slug: str, kind: str) -> List[List[str]]:
    """
    Open /in/<slug>/details/<kind>/ and return one list-of-text-lines per entry.
    These pages serve the complete list and render reliably under focus emulation.
    Polls for entity nodes so a slow render is not mistaken for 'no entries'.
    """
    try:
        driver.get(f"https://www.linkedin.com/in/{slug}/details/{kind}/")
    except Exception:
        return []
    _activate(driver)
    deadline = time.time() + 15
    while time.time() < deadline:
        try:
            n = driver.execute_script(
                "return document.querySelectorAll('main [componentkey^=\"entity-collection-item\"]').length")
        except Exception:
            n = 0
        if n:
            break
        driver.execute_script("window.scrollBy(0, 600)")
        time.sleep(1.0)
    _settle(driver, scrolls=5)
    try:
        return driver.execute_script(_ENTITY_JS) or []
    except Exception as exc:
        logger.warning("  detail harvest failed for %s/%s: %s", slug, kind, exc)
        return []


def harvest_activity(driver: webdriver.Chrome) -> str:
    """Return the Activity feed's text from the loaded main profile (for posts)."""
    _settle(driver, scrolls=5)
    try:
        return driver.execute_script(r"""
            let best = '';
            document.querySelectorAll('main h2, main h3').forEach(h => {
                if ((h.innerText || '').trim().toLowerCase() === 'activity') {
                    let s = h;
                    for (let i = 0; i < 7 && s; i++) { if (s.tagName === 'SECTION') break; s = s.parentElement; }
                    s = s || h.parentElement;
                    const t = (s.innerText || '').trim();
                    if (t.length > best.length) best = t;
                }
            });
            return best;
        """) or ""
    except Exception:
        return ""


def harvest_recommendations_text(driver: webdriver.Chrome, slug: str) -> str:
    """Return the text of /in/<slug>/details/recommendations/ (no entity nodes)."""
    try:
        driver.get(f"https://www.linkedin.com/in/{slug}/details/recommendations/")
    except Exception:
        return ""
    _activate(driver)
    time.sleep(4)
    _settle(driver, scrolls=5)
    try:
        return driver.execute_script(
            "return (document.querySelector('main') || document.body).innerText || ''") or ""
    except Exception:
        return ""


_DEGREE_RE = re.compile(r"^·?\s*(1st|2nd|3rd)\b", re.I)


_REL_LINE_RE = re.compile(
    r"([A-Z][a-z]+ \d{1,2}, \d{4}|\b(19|20)\d{2}\b).*"
    r"(worked|studied|managed|was |were |taught|different compan|same (team|group|compan))",
    re.I)
# trailing chrome on the /details/recommendations/ page, where the list ends
_REC_END_RE = re.compile(
    r"^(More profiles for you|People you may know|You might like|Explore Premium|"
    r"Others named|People also viewed)$", re.I)


def parse_recommendations(section_text: str) -> List[Dict]:
    """
    Parse received recommendations from /details/recommendations/ text. Each block:
        <name> / "· 3rd+" / <headline> / <date + relationship> / <body…>
    Entries are delimited by their relationship/date line; the header of the next
    entry (name, optional degree, headline) sits just above its own date line.
    """
    if not section_text:
        return []
    lines = _clean_lines(section_text)
    out: List[str] = []
    for l in lines:
        if _REC_END_RE.match(l):
            break   # reached the "More profiles for you" footer
        if (l.lower().rstrip("s") in {"recommendation", "received", "given"}
                or re.match(r"(received|given)\s*\(\d+\)", l, re.I)
                or l.lower() == "show all"):
            continue
        out.append(l)
    lines = out
    rel_idx = [i for i, l in enumerate(lines) if _REL_LINE_RE.search(l)]
    if not rel_idx:
        return []
    recs: List[Dict] = []
    for k, ri in enumerate(rel_idx):
        # header of THIS entry: the line before ri is the headline, optionally a
        # degree line above it, and the name above that.
        hl_i = ri - 1
        headline = lines[hl_i] if hl_i >= 0 else ""
        name_i = hl_i - 1
        if name_i >= 0 and _DEGREE_RE.match(lines[name_i]):
            name_i -= 1
        name = lines[name_i] if name_i >= 0 else ""
        # body runs from after the date line to just above the NEXT entry's header
        end = rel_idx[k + 1] - 1 if k + 1 < len(rel_idx) else len(lines)
        if k + 1 < len(rel_idx):
            nxt_name_i = rel_idx[k + 1] - 2
            if nxt_name_i - 1 >= 0 and _DEGREE_RE.match(lines[nxt_name_i]):
                nxt_name_i -= 1
            end = nxt_name_i
        text = "\n".join(lines[ri + 1:end]).strip()
        if name:
            recs.append({"recommenderName": name, "recommenderHeadline": headline,
                         "relationship": lines[ri], "text": text})
    return recs


def parse_posts(activity_text: str, author: str = "") -> List[Dict]:
    """Parse the Activity card's visible text into recent posts (best-effort)."""
    if not activity_text:
        return []
    text = activity_text
    # cut the leading "Activity / N followers / Follow / Posts…" chrome
    text = re.sub(r"^Activity\s*", "", text, flags=re.I)
    posts: List[Dict] = []
    # each post block tends to start with the author's name line; split on it
    marker = author.strip()
    if marker and marker in text:
        chunks = [c for c in text.split(marker) if c.strip()]
    else:
        chunks = re.split(r"\n(?=\s*\d+\s*(yr|mo|wk|d|h)\b)", text)
    for c in chunks:
        ago = ""
        m = re.search(r"\b(\d+)\s*(yr|mo|wk|d|h)\b\s*•", c)
        if m:
            ago = m.group(0).replace("•", "").strip()
        # body: after the "… ago •" marker up to the reactions counters
        body = c
        if m:
            body = c[m.end():]
        body = re.sub(r"\n\s*\d[\d,]*\s*\n\s*\d[\d,]*\s*\n\s*\d[\d,]*\s*$", "", body)
        body = re.sub(r"(Follow|Show all|… more|Launching a project)", "", body).strip()
        body = "\n".join(l for l in body.split("\n") if l.strip())
        if len(body) > 40:
            posts.append({"postedAgo": ago, "text": body[:3000]})
        if len(posts) >= 5:
            break
    return posts


def extract_contact_info(driver: webdriver.Chrome, slug: str) -> Dict:
    """
    Open the Contact-info overlay and return whatever the person has chosen to
    share (profile url, websites, email, phone, etc.). Empty when nothing is
    shared or the overlay does not render.
    """
    try:
        driver.get(f"https://www.linkedin.com/in/{slug}/overlay/contact-info/")
        _activate(driver)
    except Exception:
        return {}
    info: Dict = {"websites": [], "email": None, "phone": None, "twitter": None,
                  "profileUrl": "", "raw": ""}
    deadline = time.time() + 12
    while time.time() < deadline:
        data = driver.execute_script(r"""
            const dlg = document.querySelector('[role="dialog"]');
            if (!dlg) return null;
            const txt = (dlg.innerText || '').trim();
            if (txt.length < 20 || /^this is a modal window\.?$/i.test(txt)) return null;
            const links = [...dlg.querySelectorAll('a[href]')]
                .map(a => a.getAttribute('href'))
                .filter(h => h && !h.startsWith('#') && !/\/overlay\//.test(h));
            return {txt, links};
        """)
        if data:
            info["raw"] = data["txt"][:2000]
            for h in data["links"]:
                low = h.lower()
                if low.startswith("mailto:"):
                    info["email"] = h.split(":", 1)[1]
                elif low.startswith("tel:"):
                    info["phone"] = h.split(":", 1)[1]
                elif "twitter.com" in low or "x.com" in low:
                    info["twitter"] = h
                elif "linkedin.com/in/" in low and not info["profileUrl"]:
                    info["profileUrl"] = h.split("?")[0]
                elif h.startswith("http"):
                    info["websites"].append(h)
            # phone/email that render as plain text, not links
            if not info["email"]:
                m = re.search(r"[\w.+-]+@[\w-]+\.[\w.-]+", data["txt"])
                if m:
                    info["email"] = m.group(0)
            return info
        time.sleep(1.0)
    return info


def map_to_schema(raw: Dict) -> Dict:
    """Turn the raw extraction into the final profile object."""
    if not raw:
        return {}

    url  = raw.get("linkedinUrl", "")
    slug = public_identifier(url)
    top  = parse_top_card(raw.get("topCardText", ""),
                          raw.get("title", "").split(" | ")[0].strip())
    name = split_name(top["name"])

    sections = raw.get("_sections", {}) or {}

    def parsed(name):
        parser = _SECTION_PARSERS[name]
        return [parser(e) for e in sections.get(name, []) if e]

    experience     = parsed("experience")
    education      = parsed("education")
    certifications = parsed("certifications")
    projects       = parsed("projects")
    skills         = parsed("skills")
    languages      = parsed("languages")

    recommendations = parse_recommendations(raw.get("_rec_text", ""))
    posts = parse_posts(raw.get("_activity", ""), author=top["name"])

    present = [{"companyName": e["companyName"]} for e in experience
               if e.get("endDate", {}).get("text") == "Present" and e.get("companyName")]
    current = present or ([{"companyName": top["currentCompany"]}]
                          if top["currentCompany"] else [])
    followers = parse_count(raw.get("followersRaw"))
    contact = raw.get("_contact", {}) or {}

    return {
        "id":               raw.get("entityId"),
        "entityId":         raw.get("entityId"),
        "publicIdentifier": slug,
        "linkedinUrl":      url,
        "firstName":        name["firstName"],
        "lastName":         name["lastName"],
        "headline":         top["headline"],
        "pronouns":         top["pronouns"],
        "about":            raw.get("about", ""),
        "photo":            raw.get("photo", ""),
        "verified":         bool(raw.get("verified")),
        "premium":          bool(raw.get("premium")),
        "influencer":       bool(raw.get("influencer")),
        "openToWork":       bool(raw.get("openToWork")),
        "hiring":           bool(raw.get("hiring")),
        "location":         {"linkedinText": top["location"], "parsed": None},
        "connectionsCount": parse_count(raw.get("connectionsRaw")),
        "followerCount":    followers,
        "influenceScore":   influence_score(followers),
        "contactInfo":      contact,
        "currentPosition":  current,
        "experience":       experience,
        "education":        education,
        "certifications":   certifications,
        "projects":         projects,
        "skills":           skills,
        "languages":        languages,
        "posts":            posts,
        "receivedRecommendations": recommendations,
        # Present-but-null: not available from the public page.
        "registeredAt":     None,
    }


def scrape_profile(driver: webdriver.Chrome, slug: str,
                   with_details: bool = True) -> Dict:
    """Scrape one profile by slug. Returns {} if it does not render."""
    driver.get(f"https://www.linkedin.com/in/{slug}/")
    _activate(driver)
    time.sleep(5)
    if is_blocked(driver):
        logger.warning("  %s: blocked/challenge wall", slug)
        return {}
    _settle(driver, scrolls=3)

    raw = extract_profile_dom(driver)
    if not raw or (not raw.get("topCardText") and not raw.get("title")):
        logger.warning("  %s: profile did not render", slug)
        return {}

    if with_details:
        # Posts come from the Activity feed on the MAIN page — capture it before
        # navigating away to the detail pages.
        raw["_activity"] = harvest_activity(driver)
        # Each list section comes from its own /details/<kind>/ page (complete
        # list, reliable render). Recommendations and contact-info last.
        sections: Dict[str, List[List[str]]] = {}
        for kind, name in DETAIL_KINDS:
            sections[name] = harvest_detail(driver, slug, kind)
        raw["_sections"] = sections
        raw["_rec_text"] = harvest_recommendations_text(driver, slug)
        raw["_contact"] = extract_contact_info(driver, slug)

    profile = map_to_schema(raw)
    profile["scrapedAt"] = datetime.now(timezone.utc).isoformat()
    return profile


# ── Input / output ────────────────────────────────────────────────────────────

def load_inputs(file_path: Optional[str], urls: Optional[str]) -> List[str]:
    slugs: List[str] = []
    if urls:
        slugs += [public_identifier(u) for u in urls.split(",") if u.strip()]
    if file_path and os.path.exists(file_path):
        with open(file_path, encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if line and not line.startswith("#"):
                    slugs.append(public_identifier(line))
    # dedupe, keep order
    seen, out = set(), []
    for s in slugs:
        if s and s not in seen:
            seen.add(s)
            out.append(s)
    return out


def load_existing(out_path: str) -> List[Dict]:
    try:
        with open(out_path, encoding="utf-8") as f:
            data = json.load(f)
            return data if isinstance(data, list) else []
    except (FileNotFoundError, json.JSONDecodeError):
        return []


def save(out_path: str, data: List[Dict]) -> None:
    tmp = out_path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
    os.replace(tmp, out_path)   # atomic — never leaves a half-written file


# ── Main ──────────────────────────────────────────────────────────────────────

def main() -> None:
    ap = argparse.ArgumentParser(
        description="Standalone LinkedIn profile scraper (attaches to a logged-in Chrome).")
    ap.add_argument("--file", default="profiles.txt",
                    help="file of slugs/URLs, one per line (default profiles.txt)")
    ap.add_argument("--urls", default="",
                    help="comma-separated slugs/URLs, instead of or on top of --file")
    ap.add_argument("--out", default="linkedin_profiles.json",
                    help="output JSON array (default linkedin_profiles.json)")
    ap.add_argument("--port", type=int, default=9222, help="Chrome debug port")
    ap.add_argument("--no-details", action="store_true",
                    help="skip experience/education (header + about only; faster, lighter)")
    ap.add_argument("--refresh", action="store_true",
                    help="re-scrape people already in the output file")
    ap.add_argument("--min-sleep", type=float, default=15.0,
                    help="min seconds between people (default 15)")
    ap.add_argument("--max-sleep", type=float, default=30.0,
                    help="max seconds between people (default 30)")
    args = ap.parse_args()

    logging.basicConfig(level=logging.INFO,
                        format="%(asctime)s %(levelname)-7s %(message)s")

    slugs = load_inputs(args.file, args.urls)
    if not slugs:
        logger.error("No profiles given. Use --file profiles.txt or --urls \"slug1,slug2\".")
        return

    existing = load_existing(args.out)
    done = {p.get("publicIdentifier") for p in existing}
    todo = slugs if args.refresh else [s for s in slugs if s not in done]
    logger.info("%d requested | %d already saved | %d to scrape",
                len(slugs), len(done), len(todo))

    try:
        driver = setup_driver(args.port)
        driver.current_url  # probe the connection
    except Exception as exc:
        logger.error("Cannot attach to Chrome on port %d: %s", args.port, exc)
        logger.error("Launch Chrome with --remote-debugging-port=%d and log into "
                     "LinkedIn first (see the header of this file).", args.port)
        return

    by_slug = {p.get("publicIdentifier"): p for p in existing}
    consecutive_empty = 0

    for i, slug in enumerate(todo, 1):
        logger.info("[%d/%d] %s", i, len(todo), slug)
        try:
            profile = scrape_profile(driver, slug, with_details=not args.no_details)
        except Exception as exc:
            logger.error("  %s: error %s", slug, exc)
            profile = {}

        if profile:
            by_slug[slug] = profile
            save(args.out, list(by_slug.values()))
            logger.info("  saved: %s %s — %s followers, %d roles, %d schools",
                        profile.get("firstName", ""), profile.get("lastName", ""),
                        profile.get("followerCount"), len(profile.get("experience", [])),
                        len(profile.get("education", [])))
            consecutive_empty = 0
        else:
            consecutive_empty += 1
            # Repeated empties almost always mean a throttle/soft-block, not a run
            # of coincidentally-empty profiles — back off hard before giving up.
            if consecutive_empty >= 3:
                cool = 120
                logger.warning("  %d empty in a row — likely throttled; cooling %ds",
                               consecutive_empty, cool)
                time.sleep(cool)

        if i < len(todo):
            time.sleep(random.uniform(args.min_sleep, args.max_sleep))

    logger.info("Done — %d profiles in %s", len(by_slug), args.out)


if __name__ == "__main__":
    main()
