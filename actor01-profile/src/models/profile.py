"""Strongly typed Pydantic v2 models for Actor input and dataset output."""

from __future__ import annotations

import re
from datetime import UTC, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, StrictBool, field_validator

from src.core.errors import ValidationError

_EMAIL_RE = re.compile(r"^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$")

DataSourceType = Literal["auto", "authorized_html", "linkedin_oauth", "fixture"]
IdentifierKind = Literal["username", "url", "urn"]


class ActorInput(BaseModel):
    """Validated Actor input configuration."""

    model_config = ConfigDict(extra="ignore", str_strip_whitespace=False)

    username: str
    includeEmail: StrictBool = False
    dataSource: DataSourceType = "auto"
    sourceHtml: str | None = None
    consentedEmail: str | None = None
    allowFixtureFallback: StrictBool = False
    linkedinAccessToken: str | None = None

    @field_validator("username", mode="before")
    @classmethod
    def _validate_username_present(cls, value: object) -> str:
        if not isinstance(value, str) or not value.strip():
            raise ValueError("'username' must be a non-empty string.")
        return value.strip()

    @field_validator("consentedEmail", mode="before")
    @classmethod
    def _validate_consented_email(cls, value: object) -> str | None:
        if value is None:
            return None
        if not isinstance(value, str):
            raise ValueError("'consentedEmail' must be a string when provided.")
        cleaned = value.strip()
        if not cleaned:
            return None
        if not _EMAIL_RE.match(cleaned):
            raise ValueError("'consentedEmail' is not a valid email address.")
        return cleaned.lower()

    @field_validator("sourceHtml", "linkedinAccessToken", mode="before")
    @classmethod
    def _validate_optional_str(cls, value: object) -> str | None:
        if value is None:
            return None
        if not isinstance(value, str):
            raise ValueError("Field must be a string or null.")
        return value if value.strip() else None


def parse_actor_input(raw_input: dict[str, object]) -> ActorInput:
    """Parse raw dictionary input into ActorInput, raising ValidationError on invalid fields."""
    if not isinstance(raw_input, dict):
        raise ValidationError("Actor input must be a JSON object.")
    try:
        return ActorInput.model_validate(raw_input)
    except Exception as exc:
        raise ValidationError(f"Invalid Actor input: {exc}") from exc


class ExperienceItem(BaseModel):
    """Normalized work experience entry."""

    companyName: str
    companyUrl: str | None = None
    title: str | None = None
    employmentType: str | None = None
    location: str | None = None
    startDate: str | None = None
    endDate: str | None = None
    description: str | None = None


class EducationItem(BaseModel):
    """Normalized education entry."""

    schoolName: str
    schoolUrl: str | None = None
    degree: str | None = None
    fieldOfStudy: str | None = None
    startDate: str | None = None
    endDate: str | None = None


class CertificationItem(BaseModel):
    """Normalized certification / credential entry."""

    name: str
    authority: str | None = None
    issuedDate: str | None = None
    credentialUrl: str | None = None


class LanguageItem(BaseModel):
    """Normalized language proficiency entry."""

    name: str
    proficiency: str | None = None


class ProfileRecord(BaseModel):
    """Canonical output dataset item for a LinkedIn profile."""

    input: str
    identifierType: IdentifierKind
    username: str
    urn: str | None = None
    profileUrl: str | None = None
    firstName: str | None = None
    lastName: str | None = None
    fullName: str | None = None
    headline: str | None = None
    about: str | None = None
    location: str | None = None
    profilePicture: str | None = None
    email: str | None = None
    experience: list[ExperienceItem] = Field(default_factory=list)
    education: list[EducationItem] = Field(default_factory=list)
    skills: list[str] = Field(default_factory=list)
    certifications: list[CertificationItem] = Field(default_factory=list)
    languages: list[LanguageItem] = Field(default_factory=list)
    source: str
    status: Literal["success"] = "success"
    extractedAt: str = Field(
        default_factory=lambda: datetime.now(UTC).isoformat()
    )
