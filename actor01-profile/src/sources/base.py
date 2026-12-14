"""Data-source abstraction separating profile acquisition from parsing."""

from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Literal, Protocol

from src.validators.profile_identifier import ProfileIdentifier

PayloadKind = Literal["html", "json"]


@dataclass(frozen=True, slots=True)
class RawProfilePayload:
    """Raw payload returned by an authorized profile data source."""

    source_name: str
    content_type: PayloadKind
    raw_html: str | None = None
    raw_json: dict[str, Any] | None = None
    metadata: dict[str, Any] = field(default_factory=dict)


class ProfileSource(Protocol):
    """Async interface implemented by all authorized profile data sources."""

    name: str

    async def fetch(self, identifier: ProfileIdentifier) -> RawProfilePayload:
        """Fetch raw profile content for a validated identifier."""
