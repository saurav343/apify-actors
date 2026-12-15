#!/usr/bin/env python3
"""Convert the enriched profile JSON into a multi-sheet .xlsx workbook.

Usage: python3 to_excel.py <input.json> <output.xlsx>
"""
import json
import sys

from openpyxl import Workbook
from openpyxl.styles import Font, Alignment
from openpyxl.utils import get_column_letter

inp, outp = sys.argv[1], sys.argv[2]
with open(inp, encoding="utf-8") as f:
    data = json.load(f)
if isinstance(data, dict):
    data = [data]

HEADER = Font(bold=True)
WRAP = Alignment(wrap_text=True, vertical="top")
TOP = Alignment(vertical="top")


def finish(ws, wrap_cols=(), cap=70):
    for c in ws[1]:
        c.font = HEADER
        c.alignment = TOP
    for col in ws.columns:
        letter = get_column_letter(col[0].column)
        header = col[0].value
        width = max((len(str(c.value)) for c in col[1:] if c.value is not None), default=10)
        width = max(width, len(str(header)) if header else 0)
        if header in wrap_cols:
            ws.column_dimensions[letter].width = 60
            for c in col[1:]:
                c.alignment = WRAP
        else:
            ws.column_dimensions[letter].width = min(width + 2, cap)
            for c in col[1:]:
                c.alignment = TOP
    ws.freeze_panes = "A2"


def get(d, path):
    cur = d
    for part in path.split("."):
        cur = cur.get(part) if isinstance(cur, dict) else None
    return cur


wb = Workbook()

# ---- Profile ----
ws = wb.active
ws.title = "Profile"
cols = [
    ("publicIdentifier", "Public ID"), ("firstName", "First name"),
    ("lastName", "Last name"), ("headline", "Headline"),
    ("location.linkedinText", "Location"), ("openToWork", "Open to work"),
    ("openToWorkDetail", "Open-to-work detail"),
    ("followerCount", "Followers"), ("connectionsCount", "Connections"),
    ("contactInfo.email", "Email"), ("contactInfo.phone", "Phone"),
    ("contactInfo.twitter", "Twitter"),
    ("influenceScore", "Influence score"), ("premium", "Premium"),
    ("verified", "Verified"), ("linkedinUrl", "LinkedIn URL"),
    ("entityId", "Entity ID"), ("scrapedAt", "Scraped at"),
]
ws.append([lbl for _, lbl in cols])


def joinval(v):
    return ", ".join(v) if isinstance(v, list) else v


for p in data:
    ws.append([joinval(get(p, k)) for k, _ in cols])
finish(ws)

# ---- Contact info (websites + raw) ----
wci = wb.create_sheet("Contact info")
wci.append(["Public ID", "Email", "Phone", "Twitter", "Websites", "Raw"])
for p in data:
    ci = p.get("contactInfo") or {}
    wci.append([p["publicIdentifier"], ci.get("email"), ci.get("phone"),
                ci.get("twitter"), ", ".join(ci.get("websites") or []), ci.get("raw")])
finish(wci, wrap_cols=("Raw",))

# ---- Experience ----
we = wb.create_sheet("Experience")
we.append(["Public ID", "Position", "Company", "Employment type", "Duration",
           "Location", "Description", "Skills"])
for p in data:
    for e in p.get("experience", []):
        we.append([p["publicIdentifier"], e.get("position"), e.get("companyName"),
                   e.get("employmentType"), e.get("duration"), e.get("location"),
                   e.get("description"), e.get("skills")])
finish(we, wrap_cols=("Description",))

# ---- Education ----
wd = wb.create_sheet("Education")
wd.append(["Public ID", "School", "Degree", "Period", "School URL"])
for p in data:
    for ed in p.get("education", []):
        wd.append([p["publicIdentifier"], ed.get("schoolName"), ed.get("degree"),
                   ed.get("period"), ed.get("schoolUrl")])
finish(wd)

# ---- Certifications ----
wc = wb.create_sheet("Certifications")
wc.append(["Public ID", "Name", "Issuer", "Issued"])
for p in data:
    for c in p.get("certifications", []):
        wc.append([p["publicIdentifier"], c.get("name"), c.get("issuer"), c.get("issued")])
finish(wc)

# ---- Projects ----
wp = wb.create_sheet("Projects")
wp.append(["Public ID", "Project", "Description", "Skills"])
for p in data:
    for pr in p.get("projects", []):
        wp.append([p["publicIdentifier"], pr.get("name"), pr.get("description"), pr.get("skills")])
finish(wp, wrap_cols=("Description",))

# ---- Skills ----
wsk = wb.create_sheet("Skills")
wsk.append(["Public ID", "Skill", "Used in / context", "Endorsements"])
for p in data:
    for s in p.get("skills", []):
        wsk.append([p["publicIdentifier"], s.get("name"), s.get("context"), s.get("endorsements")])
finish(wsk, wrap_cols=("Used in / context",))

# ---- Languages ----
wl = wb.create_sheet("Languages")
wl.append(["Public ID", "Language", "Proficiency"])
for p in data:
    for lg in p.get("languages", []):
        wl.append([p["publicIdentifier"], lg.get("name"), lg.get("proficiency")])
finish(wl)

# ---- Recommendations ----
wr = wb.create_sheet("Recommendations")
wr.append(["Public ID", "Recommender", "Headline", "Relationship", "Text"])
for p in data:
    for r in p.get("receivedRecommendations", []):
        wr.append([p["publicIdentifier"], r.get("recommenderName"), r.get("recommenderHeadline"),
                   r.get("relationship"), r.get("text")])
finish(wr, wrap_cols=("Text", "Relationship"))

# ---- Posts ----
wpo = wb.create_sheet("Posts")
wpo.append(["Public ID", "Type", "Posted", "Repost of", "Reactions", "Comments", "Reposts", "Text"])
for p in data:
    for po in p.get("posts", []):
        wpo.append([p["publicIdentifier"], po.get("type"), po.get("postedAgo"),
                    po.get("repostOf"), po.get("reactions"), po.get("comments"),
                    po.get("reposts"), po.get("text")])
finish(wpo, wrap_cols=("Text",))

wb.save(outp)
print(f"wrote {outp}")
