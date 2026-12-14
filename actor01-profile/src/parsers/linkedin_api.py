"""Parser for official LinkedIn OAuth 2.0 / OpenID Connect userinfo responses."""

from __future__ import annotations

from typing import Any

from src.core.errors import ParsingError
from src.parsers.intermediate import ParsedProfileData


def parse_linkedin_oauth_json(payload: dict[str, Any]) -> ParsedProfileData:
    """Convert official LinkedIn OpenID Connect userinfo JSON to ParsedProfileData."""
    if not isinstance(payload, dict) or not payload:
        raise ParsingError("LinkedIn OAuth payload is empty or invalid.")

    result = ParsedProfileData(has_profile_signals=True)
    sub = payload.get("sub")
    if isinstance(sub, str) and sub.strip():
        cleaned_sub = sub.strip()
        result.urn = cleaned_sub
        result.declared_identifiers.append(cleaned_sub)

    given_name = payload.get("given_name")
    family_name = payload.get("family_name")
    full_name = payload.get("name")
    picture = payload.get("picture")
    email = payload.get("email")
    email_verified = payload.get("email_verified")

    if isinstance(given_name, str) and given_name.strip():
        result.first_name = given_name.strip()
    if isinstance(family_name, str) and family_name.strip():
        result.last_name = family_name.strip()
    if isinstance(full_name, str) and full_name.strip():
        result.full_name = full_name.strip()
    if isinstance(picture, str) and picture.strip():
        result.profile_picture = picture.strip()
    if isinstance(email, str) and email.strip() and email_verified is not False:
        result.authorized_email = email.strip().lower()

    locale = payload.get("locale")
    if isinstance(locale, dict):
        country = locale.get("country")
        language = locale.get("language")
        if isinstance(country, str) and country.strip():
            result.location = country.strip()
        if isinstance(language, str) and language.strip():
            result.languages.append({"name": language.strip(), "proficiency": None})
    elif isinstance(locale, str) and locale.strip():
        result.languages.append({"name": locale.strip(), "proficiency": None})

    return result
