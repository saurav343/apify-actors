"""Intermediate parsed profile structure before normalization."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any


@dataclass(slots=True)
class ParsedProfileData:
    """Raw structured fields extracted by HTML/JSON parsers."""

    declared_identifiers: list[str] = field(default_factory=list)
    profile_url: str | None = None
    urn: str | None = None
    first_name: str | None = None
    last_name: str | None = None
    full_name: str | None = None
    headline: str | None = None
    about: str | None = None
    location: str | None = None
    profile_picture: str | None = None
    authorized_email: str | None = None
    experience: list[dict[str, Any]] = field(default_factory=list)
    education: list[dict[str, Any]] = field(default_factory=list)
    skills: list[str] = field(default_factory=list)
    certifications: list[dict[str, Any]] = field(default_factory=list)
    languages: list[dict[str, Any]] = field(default_factory=list)
    has_profile_signals: bool = False
