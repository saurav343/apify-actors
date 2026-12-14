"""Validation and normalization for LinkedIn profile identifiers."""

from __future__ import annotations

import re
from dataclasses import dataclass
from urllib.parse import unquote, urlparse

from src.core.errors import ValidationError
from src.models.profile import IdentifierKind

_SLUG_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{1,98}[A-Za-z0-9]$")
_MEMBER_ID_RE = re.compile(r"^ACoA[A-Za-z0-9_-]{4,120}$")
_URN_PREFIX_RE = re.compile(
    r"^urn:li:(?:fsd_profile|member|person):([A-Za-z0-9_-]{3,128})$"
)
_LOCALE_SEGMENT_RE = re.compile(r"^[a-z]{2}(?:-[A-Za-z]{2})?$")


@dataclass(frozen=True, slots=True)
class ProfileIdentifier:
    """Normalized representation of a LinkedIn profile identifier."""

    raw_input: str
    kind: IdentifierKind
    normalized_id: str
    canonical_url: str | None
    urn: str | None


def _is_linkedin_host(hostname: str | None) -> bool:
    if not hostname:
        return False
    host = hostname.lower().rstrip(".")
    return host == "linkedin.com" or host.endswith(".linkedin.com")


def _extract_slug_from_url(raw_url: str) -> str:
    parsed = urlparse(raw_url)
    if parsed.scheme.lower() not in {"http", "https"}:
        raise ValidationError(
            f"Unsupported URL scheme '{parsed.scheme}'. Use http or https LinkedIn profile URL."
        )
    if not _is_linkedin_host(parsed.netloc.split("@")[-1].split(":")[0]):
        raise ValidationError(
            "Invalid profile URL domain. Expected a linkedin.com profile URL."
        )

    segments = [unquote(part) for part in parsed.path.split("/") if part]
    if len(segments) < 2 or segments[0].lower() != "in":
        raise ValidationError(
            "Invalid LinkedIn profile URL path. Expected '/in/<username>'."
        )

    # Allow optional trailing locale segment like /in/<slug>/en or /in/<slug>/en-us
    if len(segments) > 3 or (
        len(segments) == 3 and not _LOCALE_SEGMENT_RE.match(segments[2])
    ):
        raise ValidationError(
            "Invalid LinkedIn profile URL path structure after '/in/<username>'."
        )

    slug = segments[1].strip()
    if not (_SLUG_RE.match(slug) or _MEMBER_ID_RE.match(slug)):
        raise ValidationError(f"Invalid LinkedIn username slug in URL: '{slug}'.")
    return slug


def normalize_profile_identifier(raw_identifier: str | None) -> ProfileIdentifier:
    """Validate and normalize a username slug, LinkedIn profile URL, or member URN."""
    if not isinstance(raw_identifier, str) or not raw_identifier.strip():
        raise ValidationError("Profile identifier ('username') must be a non-empty string.")

    cleaned = raw_identifier.strip()

    if "://" in cleaned or cleaned.startswith("//"):
        slug = _extract_slug_from_url(cleaned)
        if _MEMBER_ID_RE.match(slug):
            return ProfileIdentifier(
                raw_input=raw_identifier,
                kind="url",
                normalized_id=slug,
                canonical_url=f"https://www.linkedin.com/in/{slug}/",
                urn=slug,
            )
        normalized_slug = slug.lower()
        return ProfileIdentifier(
            raw_input=raw_identifier,
            kind="url",
            normalized_id=normalized_slug,
            canonical_url=f"https://www.linkedin.com/in/{normalized_slug}/",
            urn=None,
        )

    # Check bare domain URL without scheme (e.g., www.linkedin.com/in/user)
    lowered = cleaned.lower()
    if lowered.startswith("linkedin.com/") or lowered.startswith("www.linkedin.com/"):
        return normalize_profile_identifier(f"https://{cleaned}")

    urn_match = _URN_PREFIX_RE.match(cleaned)
    if urn_match:
        member_id = urn_match.group(1)
        return ProfileIdentifier(
            raw_input=raw_identifier,
            kind="urn",
            normalized_id=member_id,
            canonical_url=None,
            urn=cleaned,
        )

    if _MEMBER_ID_RE.match(cleaned):
        return ProfileIdentifier(
            raw_input=raw_identifier,
            kind="urn",
            normalized_id=cleaned,
            canonical_url=None,
            urn=cleaned,
        )

    if any(ch in cleaned for ch in ("/", "\\", "?", "#", "@", " ", "<", ">")):
        raise ValidationError(
            f"Invalid LinkedIn profile identifier: '{cleaned}'."
        )

    if not _SLUG_RE.match(cleaned):
        raise ValidationError(
            f"Invalid LinkedIn username format: '{cleaned}'."
        )

    normalized_slug = cleaned.lower()
    return ProfileIdentifier(
        raw_input=raw_identifier,
        kind="username",
        normalized_id=normalized_slug,
        canonical_url=f"https://www.linkedin.com/in/{normalized_slug}/",
        urn=None,
    )
