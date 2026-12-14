"""Unified profile parser coordinating HTML/JSON parsing and identity checks."""

from __future__ import annotations

from bs4 import BeautifulSoup

from src.core.errors import (
    ParsingError,
    ProfileIdentityMismatchError,
    UnauthorizedSourceError,
    ValidationError,
)
from src.parsers.html_meta import parse_html_meta
from src.parsers.intermediate import ParsedProfileData
from src.parsers.json_ld import parse_json_ld
from src.parsers.linkedin_api import parse_linkedin_oauth_json
from src.sources.base import RawProfilePayload
from src.validators.profile_identifier import (
    ProfileIdentifier,
    normalize_profile_identifier,
)


def _merge_parsed(primary: ParsedProfileData, fallback: ParsedProfileData) -> ParsedProfileData:
    """Merge primary (JSON-LD) and fallback (HTML meta) without overwriting richer fields."""
    return ParsedProfileData(
        declared_identifiers=list(
            dict.fromkeys(primary.declared_identifiers + fallback.declared_identifiers)
        ),
        profile_url=primary.profile_url or fallback.profile_url,
        urn=primary.urn or fallback.urn,
        first_name=primary.first_name or fallback.first_name,
        last_name=primary.last_name or fallback.last_name,
        full_name=primary.full_name or fallback.full_name,
        headline=primary.headline or fallback.headline,
        about=primary.about or fallback.about,
        location=primary.location or fallback.location,
        profile_picture=primary.profile_picture or fallback.profile_picture,
        authorized_email=primary.authorized_email or fallback.authorized_email,
        experience=primary.experience or fallback.experience,
        education=primary.education or fallback.education,
        skills=primary.skills or fallback.skills,
        certifications=primary.certifications or fallback.certifications,
        languages=primary.languages or fallback.languages,
        has_profile_signals=primary.has_profile_signals or fallback.has_profile_signals,
    )


def _verify_identity_alignment(
    requested: ProfileIdentifier, parsed: ParsedProfileData, *, is_oauth_json: bool = False
) -> None:
    """Ensure declared profile identifiers in the payload do not conflict with request."""
    if (
        requested.urn
        and parsed.urn
        and requested.urn != parsed.urn
        and parsed.urn.removeprefix("urn:li:fsd_profile:") != requested.normalized_id
    ):
        raise ProfileIdentityMismatchError(requested.normalized_id, parsed.urn)

    if is_oauth_json and requested.kind in {"username", "url"}:
        # LinkedIn OIDC /v2/userinfo returns 'sub' (member URN), not vanity username slug.
        raise UnauthorizedSourceError(
            "LinkedIn OAuth self-profile API cannot verify or look up arbitrary vanity "
            "usernames/URLs; pass the authenticated member's URN matching 'sub'."
        )

    if not parsed.declared_identifiers:
        return

    normalized_declared: list[ProfileIdentifier] = []
    for raw_ident in parsed.declared_identifiers:
        try:
            normalized_declared.append(normalize_profile_identifier(raw_ident))
        except ValidationError:
            continue

    if not normalized_declared:
        return

    if requested.kind in {"username", "url"}:
        for decl in normalized_declared:
            if decl.kind in {"username", "url"} and decl.normalized_id != requested.normalized_id:
                raise ProfileIdentityMismatchError(
                    requested.normalized_id, decl.normalized_id
                )
    elif requested.kind == "urn":
        for decl in normalized_declared:
            if decl.kind == "urn" and decl.normalized_id != requested.normalized_id:
                raise ProfileIdentityMismatchError(
                    requested.normalized_id, decl.normalized_id
                )


def parse_raw_payload(
    payload: RawProfilePayload, requested_identifier: ProfileIdentifier
) -> ParsedProfileData:
    """Parse RawProfilePayload (HTML or JSON) and verify identity consistency."""
    if payload.content_type == "json":
        if payload.raw_json is None:
            raise ParsingError("JSON payload is missing raw_json content.")
        parsed = parse_linkedin_oauth_json(payload.raw_json)
        _verify_identity_alignment(requested_identifier, parsed, is_oauth_json=True)
        return parsed

    if payload.content_type == "html":
        if not payload.raw_html or not payload.raw_html.strip():
            raise ParsingError("HTML payload is empty.")
        soup = BeautifulSoup(payload.raw_html, "html.parser")
        json_ld_data = parse_json_ld(soup)
        meta_data = parse_html_meta(soup)
        merged = _merge_parsed(json_ld_data, meta_data)
        if not merged.has_profile_signals:
            raise ParsingError(
                "No recognizable profile data (JSON-LD Person or OpenGraph/meta profile tags) "
                "was found in the supplied HTML."
            )
        _verify_identity_alignment(requested_identifier, merged)
        return merged

    raise ParsingError(f"Unsupported payload content type: '{payload.content_type}'.")
