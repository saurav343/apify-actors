"""Schema.org JSON-LD parser for authorized profile HTML."""

from __future__ import annotations

import json
from typing import Any

from bs4 import BeautifulSoup

from src.parsers.intermediate import ParsedProfileData


def _as_list(value: Any) -> list[Any]:
    if value is None:
        return []
    if isinstance(value, list):
        return value
    return [value]


def _is_type(node: dict[str, Any], target_type: str) -> bool:
    node_type = node.get("@type")
    if isinstance(node_type, str):
        return node_type.lower() == target_type.lower()
    if isinstance(node_type, list):
        return any(isinstance(t, str) and t.lower() == target_type.lower() for t in node_type)
    return False


def _find_person_nodes(payload: Any) -> list[dict[str, Any]]:
    """Recursively locate Schema.org Person objects inside a JSON-LD payload."""
    found: list[dict[str, Any]] = []
    if isinstance(payload, list):
        for item in payload:
            found.extend(_find_person_nodes(item))
        return found

    if not isinstance(payload, dict):
        return found

    if _is_type(payload, "Person"):
        found.append(payload)
        return found

    main_entity = payload.get("mainEntity")
    if main_entity is not None:
        found.extend(_find_person_nodes(main_entity))

    graph = payload.get("@graph")
    if graph is not None:
        found.extend(_find_person_nodes(graph))

    return found


def _extract_image_url(image_field: Any) -> str | None:
    if isinstance(image_field, str):
        return image_field.strip() or None
    if isinstance(image_field, dict):
        for key in ("contentUrl", "url"):
            val = image_field.get(key)
            if isinstance(val, str) and val.strip():
                return val.strip()
    if isinstance(image_field, list):
        for item in image_field:
            url = _extract_image_url(item)
            if url:
                return url
    return None


def _extract_address(address_field: Any) -> str | None:
    if isinstance(address_field, str):
        return address_field.strip() or None
    if isinstance(address_field, dict):
        parts = [
            address_field.get("addressLocality"),
            address_field.get("addressRegion"),
            address_field.get("addressCountry"),
        ]
        cleaned = [
            str(p["name"] if isinstance(p, dict) and "name" in p else p).strip()
            for p in parts
            if p
        ]
        if cleaned:
            return ", ".join(cleaned)
        name = address_field.get("name")
        if isinstance(name, str) and name.strip():
            return name.strip()
    return None


def _extract_experience(works_for: Any) -> list[dict[str, Any]]:
    items: list[dict[str, Any]] = []
    for entry in _as_list(works_for):
        if isinstance(entry, str) and entry.strip():
            items.append({"companyName": entry.strip()})
            continue
        if not isinstance(entry, dict):
            continue
        company_name = entry.get("name") or entry.get("companyName")
        if not isinstance(company_name, str) or not company_name.strip():
            continue
        items.append(
            {
                "companyName": company_name.strip(),
                "companyUrl": entry.get("url") or entry.get("companyUrl"),
                "title": entry.get("jobTitle") or entry.get("title"),
                "employmentType": entry.get("employmentType"),
                "location": _extract_address(entry.get("location") or entry.get("address")),
                "startDate": entry.get("startDate"),
                "endDate": entry.get("endDate"),
                "description": entry.get("description"),
            }
        )
    return items


def _extract_education(alumni_of: Any) -> list[dict[str, Any]]:
    items: list[dict[str, Any]] = []
    for entry in _as_list(alumni_of):
        if isinstance(entry, str) and entry.strip():
            items.append({"schoolName": entry.strip()})
            continue
        if not isinstance(entry, dict):
            continue
        school_name = entry.get("name") or entry.get("schoolName")
        if not isinstance(school_name, str) or not school_name.strip():
            continue
        items.append(
            {
                "schoolName": school_name.strip(),
                "schoolUrl": entry.get("url") or entry.get("schoolUrl"),
                "degree": entry.get("degree") or entry.get("degreeName"),
                "fieldOfStudy": entry.get("fieldOfStudy"),
                "startDate": entry.get("startDate"),
                "endDate": entry.get("endDate"),
            }
        )
    return items


def _extract_certifications(credentials: Any) -> list[dict[str, Any]]:
    items: list[dict[str, Any]] = []
    for entry in _as_list(credentials):
        if isinstance(entry, str) and entry.strip():
            items.append({"name": entry.strip()})
            continue
        if not isinstance(entry, dict):
            continue
        cert_name = entry.get("name")
        if not isinstance(cert_name, str) or not cert_name.strip():
            continue
        recognized_by = entry.get("recognizedBy") or entry.get("authority")
        authority: str | None = None
        if isinstance(recognized_by, dict):
            auth_name = recognized_by.get("name")
            if isinstance(auth_name, str) and auth_name.strip():
                authority = auth_name.strip()
        elif isinstance(recognized_by, str) and recognized_by.strip():
            authority = recognized_by.strip()
        items.append(
            {
                "name": cert_name.strip(),
                "authority": authority,
                "issuedDate": entry.get("dateCreated") or entry.get("issuedDate"),
                "credentialUrl": entry.get("url") or entry.get("credentialUrl"),
            }
        )
    return items


def _extract_languages(languages: Any) -> list[dict[str, Any]]:
    items: list[dict[str, Any]] = []
    for entry in _as_list(languages):
        if isinstance(entry, str) and entry.strip():
            items.append({"name": entry.strip(), "proficiency": None})
            continue
        if not isinstance(entry, dict):
            continue
        lang_name = entry.get("name")
        if isinstance(lang_name, str) and lang_name.strip():
            prof = entry.get("proficiency") or entry.get("alternateName")
            items.append(
                {
                    "name": lang_name.strip(),
                    "proficiency": prof.strip() if isinstance(prof, str) and prof.strip() else None,
                }
            )
    return items


def _extract_skills(knows_about: Any) -> list[str]:
    skills: list[str] = []
    for entry in _as_list(knows_about):
        if isinstance(entry, str) and entry.strip():
            skills.append(entry.strip())
        elif isinstance(entry, dict):
            name = entry.get("name")
            if isinstance(name, str) and name.strip():
                skills.append(name.strip())
    return skills


def parse_json_ld(soup: BeautifulSoup) -> ParsedProfileData:
    """Extract profile fields from Schema.org JSON-LD blocks in HTML."""
    result = ParsedProfileData()
    scripts = soup.find_all(
        "script",
        attrs={"type": lambda v: isinstance(v, str) and "ld+json" in v.lower()},
    )

    person_nodes: list[dict[str, Any]] = []
    for script in scripts:
        raw_text = script.string or script.get_text()
        if not raw_text or not raw_text.strip():
            continue
        try:
            decoded = json.loads(raw_text)
        except ValueError:
            continue
        person_nodes.extend(_find_person_nodes(decoded))

    if not person_nodes:
        return result

    person = person_nodes[0]
    result.has_profile_signals = True

    if isinstance(person.get("url"), str) and person["url"].strip():
        result.profile_url = person["url"].strip()
        result.declared_identifiers.append(result.profile_url)

    for same in _as_list(person.get("sameAs")):
        if isinstance(same, str) and "linkedin.com/in/" in same.lower():
            result.declared_identifiers.append(same.strip())

    if isinstance(person.get("givenName"), str) and person["givenName"].strip():
        result.first_name = person["givenName"].strip()
    if isinstance(person.get("familyName"), str) and person["familyName"].strip():
        result.last_name = person["familyName"].strip()
    if isinstance(person.get("name"), str) and person["name"].strip():
        result.full_name = person["name"].strip()

    job_title = person.get("jobTitle")
    if isinstance(job_title, str) and job_title.strip():
        result.headline = job_title.strip()
    elif isinstance(job_title, list) and job_title and isinstance(job_title[0], str):
        result.headline = job_title[0].strip()

    if isinstance(person.get("description"), str) and person["description"].strip():
        result.about = person["description"].strip()

    result.location = _extract_address(person.get("address") or person.get("homeLocation"))
    result.profile_picture = _extract_image_url(person.get("image"))
    result.experience = _extract_experience(person.get("worksFor"))
    result.education = _extract_education(person.get("alumniOf"))
    result.skills = _extract_skills(person.get("knowsAbout"))
    result.certifications = _extract_certifications(person.get("hasCredential"))
    result.languages = _extract_languages(person.get("knowsLanguage"))

    return result
