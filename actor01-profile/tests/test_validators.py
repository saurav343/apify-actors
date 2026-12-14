"""Unit tests for profile identifier validation and input parsing."""

from __future__ import annotations

import pytest

from src.core.errors import ValidationError
from src.models.profile import parse_actor_input
from src.validators.profile_identifier import normalize_profile_identifier

pytestmark = pytest.mark.unit


@pytest.mark.parametrize(
    ("raw", "expected_kind", "expected_id", "expected_url", "expected_urn"),
    [
        (
            "example-user",
            "username",
            "example-user",
            "https://www.linkedin.com/in/example-user/",
            None,
        ),
        (
            "  Example-User  ",
            "username",
            "example-user",
            "https://www.linkedin.com/in/example-user/",
            None,
        ),
        (
            "https://www.linkedin.com/in/Example-User/?trk=public_profile",
            "url",
            "example-user",
            "https://www.linkedin.com/in/example-user/",
            None,
        ),
        (
            "https://in.linkedin.com/in/example-user/en",
            "url",
            "example-user",
            "https://www.linkedin.com/in/example-user/",
            None,
        ),
        (
            "www.linkedin.com/in/example-user/",
            "url",
            "example-user",
            "https://www.linkedin.com/in/example-user/",
            None,
        ),
        (
            "ACoAAExampleProfileId",
            "urn",
            "ACoAAExampleProfileId",
            None,
            "ACoAAExampleProfileId",
        ),
        (
            "urn:li:fsd_profile:ACoAAExampleProfileId",
            "urn",
            "ACoAAExampleProfileId",
            None,
            "urn:li:fsd_profile:ACoAAExampleProfileId",
        ),
        (
            "https://www.linkedin.com/in/ACoAAExampleProfileId/",
            "url",
            "ACoAAExampleProfileId",
            "https://www.linkedin.com/in/ACoAAExampleProfileId/",
            "ACoAAExampleProfileId",
        ),
    ],
)
def test_normalize_profile_identifier_valid(
    raw: str,
    expected_kind: str,
    expected_id: str,
    expected_url: str | None,
    expected_urn: str | None,
) -> None:
    ident = normalize_profile_identifier(raw)
    assert ident.kind == expected_kind
    assert ident.normalized_id == expected_id
    assert ident.canonical_url == expected_url
    assert ident.urn == expected_urn


@pytest.mark.parametrize(
    "invalid",
    [
        None,
        "",
        "   ",
        "https://evil.com/in/example-user",
        "https://evil-linkedin.com/in/example-user",
        "https://www.linkedin.com/company/openai/",
        "https://www.linkedin.com/in/example-user/details/experience/",
        "ftp://www.linkedin.com/in/example-user",
        "user/with/slash",
        "<script>alert(1)</script>",
        "a",
    ],
)
def test_normalize_profile_identifier_invalid(invalid: str | None) -> None:
    with pytest.raises(ValidationError):
        normalize_profile_identifier(invalid)


@pytest.mark.parametrize("bad_bool", ["false", "true", "yes", 1, 0, []])
def test_invalid_boolean_input_rejected(bad_bool: object) -> None:
    with pytest.raises(ValidationError):
        parse_actor_input({"username": "example-user", "includeEmail": bad_bool})


def test_invalid_consented_email_rejected() -> None:
    with pytest.raises(ValidationError):
        parse_actor_input(
            {
                "username": "example-user",
                "includeEmail": True,
                "consentedEmail": "not-an-email",
            }
        )
