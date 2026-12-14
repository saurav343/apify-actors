"""Offline synthetic fixture source for deterministic local testing."""

from __future__ import annotations

from pathlib import Path

from src.core.errors import SourceNotFoundError, SourceUnavailableError
from src.sources.base import RawProfilePayload
from src.validators.profile_identifier import ProfileIdentifier

DEFAULT_FIXTURE_PATH = Path(__file__).resolve().parents[2] / "fixtures" / "profile.html"
FIXTURE_PROFILE_ID = "example-user"


class FixtureProfileSource:
    """Reads a local synthetic HTML fixture file for offline testing and demos."""

    name = "fixture"

    def __init__(self, fixture_path: Path | None = None) -> None:
        self._fixture_path = fixture_path or DEFAULT_FIXTURE_PATH

    async def fetch(self, identifier: ProfileIdentifier) -> RawProfilePayload:
        if identifier.normalized_id != FIXTURE_PROFILE_ID:
            raise SourceNotFoundError(
                f"Offline fixture only contains synthetic profile '{FIXTURE_PROFILE_ID}', "
                f"not '{identifier.normalized_id}'."
            )
        if not self._fixture_path.exists():
            raise SourceUnavailableError(
                f"Offline fixture file not found at '{self._fixture_path}'."
            )
        html = self._fixture_path.read_text(encoding="utf-8")
        if not html.strip():
            raise SourceUnavailableError("Offline fixture file is empty.")
        return RawProfilePayload(
            source_name=self.name,
            content_type="html",
            raw_html=html,
            metadata={
                "fixture_path": str(self._fixture_path),
                "identifier": identifier.normalized_id,
            },
        )
