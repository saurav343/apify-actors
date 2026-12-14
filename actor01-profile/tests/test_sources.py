"""Unit tests for authorized data sources and retry/redaction logic."""

from __future__ import annotations

import httpx
import pytest

from src.core.errors import (
    SourceNotFoundError,
    SourceUnavailableError,
    UnauthorizedSourceError,
    ValidationError,
)
from src.core.logging import redact_secrets
from src.models.profile import parse_actor_input
from src.sources.fixture_source import FixtureProfileSource
from src.sources.linkedin_oauth import LinkedInOAuthProfileSource
from src.sources.registry import resolve_profile_source
from src.validators.profile_identifier import normalize_profile_identifier

pytestmark = pytest.mark.unit


def test_auto_mode_without_html_or_fallback_fails_loudly() -> None:
    actor_input = parse_actor_input({"username": "example-user"})
    with pytest.raises(SourceUnavailableError):
        resolve_profile_source(actor_input)


def test_authorized_html_mode_requires_source_html() -> None:
    actor_input = parse_actor_input(
        {"username": "example-user", "dataSource": "authorized_html"}
    )
    with pytest.raises(ValidationError):
        resolve_profile_source(actor_input)


def test_oauth_source_requires_token(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("LINKEDIN_ACCESS_TOKEN", raising=False)
    with pytest.raises(UnauthorizedSourceError):
        LinkedInOAuthProfileSource(None)


async def test_oauth_source_success_and_retries() -> None:
    attempts = 0

    def handler(request: httpx.Request) -> httpx.Response:
        nonlocal attempts
        attempts += 1
        assert request.headers["Authorization"] == "Bearer secret-oauth-token-1234"
        if attempts == 1:
            return httpx.Response(429, json={"message": "rate limited"})
        return httpx.Response(
            200,
            json={
                "sub": "ACoAAExampleProfileId",
                "name": "Meera Nair",
                "given_name": "Meera",
                "family_name": "Nair",
                "email": "meera@example.com",
                "picture": "https://example.com/meera.jpg",
                "locale": {"country": "IN", "language": "en"},
            },
        )

    transport = httpx.MockTransport(handler)
    source = LinkedInOAuthProfileSource(
        "secret-oauth-token-1234", transport=transport
    )
    ident = normalize_profile_identifier("ACoAAExampleProfileId")
    payload = await source.fetch(ident)

    assert attempts == 2
    assert payload.content_type == "json"
    assert payload.raw_json is not None
    assert payload.raw_json["name"] == "Meera Nair"


async def test_oauth_source_unauthorized_does_not_retry() -> None:
    attempts = 0

    def handler(_: httpx.Request) -> httpx.Response:
        nonlocal attempts
        attempts += 1
        return httpx.Response(401, json={"error": "invalid_token"})

    transport = httpx.MockTransport(handler)
    source = LinkedInOAuthProfileSource("bad-token-9999", transport=transport)
    ident = normalize_profile_identifier("ACoAAExampleProfileId")

    with pytest.raises(UnauthorizedSourceError):
        await source.fetch(ident)
    assert attempts == 1


def test_redact_secrets_masks_tokens() -> None:
    raw = "Failed with Bearer abcdef12345678 and token='supersecretvalue'"
    masked = redact_secrets(raw, extra_secrets=("supersecretvalue",))
    assert "abcdef12345678" not in masked
    assert "supersecretvalue" not in masked
    assert "***REDACTED***" in masked


async def test_fixture_source_rejects_mismatched_identifier() -> None:
    source = FixtureProfileSource()
    with pytest.raises(SourceNotFoundError):
        await source.fetch(normalize_profile_identifier("ACoAAFakeUrn12345"))
    with pytest.raises(SourceNotFoundError):
        await source.fetch(normalize_profile_identifier("other-person"))
