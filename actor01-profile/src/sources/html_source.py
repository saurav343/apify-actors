"""User-supplied authorized HTML data source."""

from __future__ import annotations

from src.core.errors import ValidationError
from src.sources.base import RawProfilePayload
from src.validators.profile_identifier import ProfileIdentifier


class AuthorizedHtmlSource:
    """Provides profile HTML explicitly supplied by the authorized caller."""

    name = "authorized_html"

    def __init__(self, source_html: str) -> None:
        if not isinstance(source_html, str) or not source_html.strip():
            raise ValidationError("'sourceHtml' must be a non-empty HTML string.")
        self._source_html = source_html

    async def fetch(self, identifier: ProfileIdentifier) -> RawProfilePayload:
        return RawProfilePayload(
            source_name=self.name,
            content_type="html",
            raw_html=self._source_html,
            metadata={"identifier": identifier.normalized_id},
        )
