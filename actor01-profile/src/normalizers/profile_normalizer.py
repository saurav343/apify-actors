"""Profile normalization and consent-gated assembly into ProfileRecord."""

from __future__ import annotations

from src.models.profile import (
    ActorInput,
    CertificationItem,
    EducationItem,
    ExperienceItem,
    LanguageItem,
    ProfileRecord,
)
from src.parsers.intermediate import ParsedProfileData
from src.validators.profile_identifier import ProfileIdentifier


def _clean_text(value: object) -> str | None:
    if not isinstance(value, str):
        return None
    collapsed = " ".join(value.split())
    return collapsed if collapsed else None


def _clean_url(value: object) -> str | None:
    if not isinstance(value, str):
        return None
    stripped = value.strip()
    if stripped.startswith("http://") or stripped.startswith("https://"):
        return stripped
    return None


def _resolve_names(
    first: str | None, last: str | None, full: str | None
) -> tuple[str | None, str | None, str | None]:
    first_clean = _clean_text(first)
    last_clean = _clean_text(last)
    full_clean = _clean_text(full)

    if not full_clean and (first_clean or last_clean):
        full_clean = " ".join(part for part in (first_clean, last_clean) if part)

    if full_clean and not first_clean and not last_clean:
        tokens = full_clean.split(" ")
        first_clean = tokens[0]
        if len(tokens) > 1:
            last_clean = " ".join(tokens[1:])

    return first_clean, last_clean, full_clean


def _dedupe_skills(skills: list[str]) -> list[str]:
    seen: set[str] = set()
    result: list[str] = []
    for raw in skills:
        cleaned = _clean_text(raw)
        if not cleaned:
            continue
        key = cleaned.lower()
        if key not in seen:
            seen.add(key)
            result.append(cleaned)
    return result


def normalize_profile(
    identifier: ProfileIdentifier,
    parsed: ParsedProfileData,
    actor_input: ActorInput,
    source_name: str,
) -> ProfileRecord:
    """Normalize intermediate parsed data into a validated ProfileRecord."""
    first_name, last_name, full_name = _resolve_names(
        parsed.first_name, parsed.last_name, parsed.full_name
    )

    email: str | None = None
    if actor_input.includeEmail:
        email = actor_input.consentedEmail or _clean_text(parsed.authorized_email)

    experience = [
        ExperienceItem(
            companyName=company,
            companyUrl=_clean_url(item.get("companyUrl")),
            title=_clean_text(item.get("title")),
            employmentType=_clean_text(item.get("employmentType")),
            location=_clean_text(item.get("location")),
            startDate=_clean_text(item.get("startDate")),
            endDate=_clean_text(item.get("endDate")),
            description=_clean_text(item.get("description")),
        )
        for item in parsed.experience
        if (company := _clean_text(item.get("companyName")))
    ]

    education = [
        EducationItem(
            schoolName=school,
            schoolUrl=_clean_url(item.get("schoolUrl")),
            degree=_clean_text(item.get("degree")),
            fieldOfStudy=_clean_text(item.get("fieldOfStudy")),
            startDate=_clean_text(item.get("startDate")),
            endDate=_clean_text(item.get("endDate")),
        )
        for item in parsed.education
        if (school := _clean_text(item.get("schoolName")))
    ]

    certifications = [
        CertificationItem(
            name=cert_name,
            authority=_clean_text(item.get("authority")),
            issuedDate=_clean_text(item.get("issuedDate")),
            credentialUrl=_clean_url(item.get("credentialUrl")),
        )
        for item in parsed.certifications
        if (cert_name := _clean_text(item.get("name")))
    ]

    languages = [
        LanguageItem(
            name=lang_name,
            proficiency=_clean_text(item.get("proficiency")),
        )
        for item in parsed.languages
        if (lang_name := _clean_text(item.get("name")))
    ]

    profile_url = _clean_url(parsed.profile_url) or identifier.canonical_url

    return ProfileRecord(
        input=identifier.raw_input,
        identifierType=identifier.kind,
        username=identifier.normalized_id,
        urn=_clean_text(parsed.urn) or identifier.urn,
        profileUrl=profile_url,
        firstName=first_name,
        lastName=last_name,
        fullName=full_name,
        headline=_clean_text(parsed.headline),
        about=_clean_text(parsed.about),
        location=_clean_text(parsed.location),
        profilePicture=_clean_url(parsed.profile_picture),
        email=email,
        experience=experience,
        education=education,
        skills=_dedupe_skills(parsed.skills),
        certifications=certifications,
        languages=languages,
        source=source_name,
        status="success",
    )
