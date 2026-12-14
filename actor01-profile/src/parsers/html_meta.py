"""Fallback OpenGraph, meta tag, and semantic HTML parser."""

from __future__ import annotations

from bs4 import BeautifulSoup

from src.parsers.intermediate import ParsedProfileData


def _meta_content(
    soup: BeautifulSoup,
    *,
    prop: str | None = None,
    name: str | None = None,
) -> str | None:
    if prop:
        tag = soup.find("meta", attrs={"property": prop})
    elif name:
        tag = soup.find("meta", attrs={"name": name})
    else:
        return None

    if tag is not None:
        content = tag.get("content")
        if isinstance(content, str) and content.strip():
            return content.strip()
    return None


def _has_canonical_rel(rel_val: object) -> bool:
    if isinstance(rel_val, list):
        return any(isinstance(item, str) and item.lower() == "canonical" for item in rel_val)
    if isinstance(rel_val, str):
        return "canonical" in rel_val.lower().split()
    return False


def parse_html_meta(soup: BeautifulSoup) -> ParsedProfileData:
    """Extract fallback profile attributes from OpenGraph/meta tags and semantic HTML."""
    result = ParsedProfileData()

    og_url = _meta_content(soup, prop="og:url")
    canonical_tag = next(
        (tag for tag in soup.find_all("link") if _has_canonical_rel(tag.get("rel"))),
        None,
    )
    canonical_raw = canonical_tag.get("href") if canonical_tag is not None else None
    canonical_href = (
        canonical_raw.strip()
        if isinstance(canonical_raw, str) and canonical_raw.strip()
        else None
    )

    for candidate in (og_url, canonical_href):
        if candidate:
            result.declared_identifiers.append(candidate)
            if not result.profile_url and "linkedin.com/in/" in candidate.lower():
                result.profile_url = candidate
            result.has_profile_signals = True

    data_owner = soup.select_one("[data-profile-username]")
    if data_owner is not None:
        val = data_owner.get("data-profile-username")
        if isinstance(val, str) and val.strip():
            result.declared_identifiers.append(val.strip())
            result.has_profile_signals = True

    first_name = _meta_content(soup, prop="profile:first_name")
    last_name = _meta_content(soup, prop="profile:last_name")
    if first_name:
        result.first_name = first_name
        result.has_profile_signals = True
    if last_name:
        result.last_name = last_name
        result.has_profile_signals = True

    og_title = _meta_content(soup, prop="og:title")
    title_text = soup.title.get_text(strip=True) if soup.title else None
    h1_tag = soup.find("h1")
    h1_text = h1_tag.get_text(strip=True) if h1_tag else None

    if h1_text:
        result.full_name = h1_text
        result.has_profile_signals = True
    elif og_title:
        cleaned_title = og_title.split("|")[0].strip()
        name_part = cleaned_title.split(" - ")[0].strip()
        if name_part:
            result.full_name = name_part
            result.has_profile_signals = True
    elif title_text:
        cleaned_title = title_text.split("|")[0].strip()
        name_part = cleaned_title.split(" - ")[0].strip()
        if name_part:
            result.full_name = name_part
            result.has_profile_signals = True

    headline_el = soup.find(class_="headline")
    if headline_el and headline_el.get_text(strip=True):
        result.headline = headline_el.get_text(strip=True)
        result.has_profile_signals = True
    elif og_title and " - " in og_title:
        parts = og_title.split("|")[0].split(" - ", 1)
        if len(parts) == 2 and parts[1].strip():
            result.headline = parts[1].strip()
            result.has_profile_signals = True

    og_desc = _meta_content(soup, prop="og:description") or _meta_content(
        soup, name="description"
    )
    if og_desc:
        result.about = og_desc
        result.has_profile_signals = True

    og_image = _meta_content(soup, prop="og:image")
    if og_image:
        result.profile_picture = og_image
        result.has_profile_signals = True

    return result
