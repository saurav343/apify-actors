"""Unit tests for HTML/JSON-LD/OAuth parsing and normalization."""

from __future__ import annotations

import json
from pathlib import Path

import pytest

from src.core.errors import ParsingError, ProfileIdentityMismatchError
from src.models.profile import parse_actor_input
from src.normalizers.profile_normalizer import normalize_profile
from src.parsers.profile_parser import parse_raw_payload
from src.sources.base import RawProfilePayload
from src.validators.profile_identifier import normalize_profile_identifier

pytestmark = pytest.mark.unit

FIXTURES_DIR = Path(__file__).resolve().parents[1] / "fixtures"


def test_fixture_extraction_matches_expected_output() -> None:
    html = (FIXTURES_DIR / "profile.html").read_text(encoding="utf-8")
    expected = json.loads((FIXTURES_DIR / "expected_output.json").read_text(encoding="utf-8"))

    actor_input = parse_actor_input({"username": "example-user", "includeEmail": False})
    ident = normalize_profile_identifier(actor_input.username)
    payload = RawProfilePayload(source_name="fixture", content_type="html", raw_html=html)

    parsed = parse_raw_payload(payload, ident)
    record = normalize_profile(ident, parsed, actor_input, "fixture").model_dump(mode="json")

    extracted_at = record.pop("extractedAt")
    assert extracted_at  # ISO timestamp present
    assert record == expected


def test_email_opt_in_and_opt_out() -> None:
    html = """
    <html><head>
      <script type="application/ld+json">
        {"@type": "Person", "name": "Aarav Sharma", "email": "leaked@example.com"}
      </script>
    </head></html>
    """
    ident = normalize_profile_identifier("example-user")
    payload = RawProfilePayload(source_name="authorized_html", content_type="html", raw_html=html)
    parsed = parse_raw_payload(payload, ident)

    opted_out = parse_actor_input(
        {
            "username": "example-user",
            "includeEmail": False,
            "consentedEmail": "Aarav@Example.com",
        }
    )
    rec_out = normalize_profile(ident, parsed, opted_out, "authorized_html")
    assert rec_out.email is None

    opted_in = parse_actor_input(
        {
            "username": "example-user",
            "includeEmail": True,
            "consentedEmail": "Aarav@Example.com",
        }
    )
    rec_in = normalize_profile(ident, parsed, opted_in, "authorized_html")
    assert rec_in.email == "aarav@example.com"


def test_profile_identity_mismatch_raises() -> None:
    html = """
    <html><head>
      <script type="application/ld+json">
        {
          "@type": "Person",
          "name": "Other User",
          "url": "https://www.linkedin.com/in/other-person/"
        }
      </script>
    </head></html>
    """
    ident = normalize_profile_identifier("example-user")
    payload = RawProfilePayload(source_name="authorized_html", content_type="html", raw_html=html)
    with pytest.raises(ProfileIdentityMismatchError):
        parse_raw_payload(payload, ident)


def test_missing_data_stays_null_or_empty() -> None:
    html = """
    <html><head>
      <script type="application/ld+json">
        {"@type": "Person", "name": "Priya"}
      </script>
    </head></html>
    """
    actor_input = parse_actor_input({"username": "priya-dev", "includeEmail": True})
    ident = normalize_profile_identifier(actor_input.username)
    payload = RawProfilePayload(source_name="authorized_html", content_type="html", raw_html=html)

    parsed = parse_raw_payload(payload, ident)
    record = normalize_profile(ident, parsed, actor_input, "authorized_html")

    assert record.firstName == "Priya"
    assert record.lastName is None
    assert record.fullName == "Priya"
    assert record.headline is None
    assert record.about is None
    assert record.location is None
    assert record.email is None
    assert record.experience == []
    assert record.education == []
    assert record.skills == []
    assert record.certifications == []
    assert record.languages == []


def test_malformed_json_ld_falls_back_to_opengraph_and_dedupes_skills() -> None:
    html = """
    <html>
      <head>
        <meta property="og:title" content="Rohan Verma - Staff Engineer | LinkedIn">
        <meta property="og:description" content="Distributed systems builder.">
        <meta property="og:url" content="https://www.linkedin.com/in/rohan-verma/">
        <script type="application/ld+json">{broken json</script>
        <script type="application/ld+json">
          {
            "@context": "https://schema.org",
            "@graph": [
              {
                "@type": "Person",
                "name": "Rohan Verma",
                "knowsAbout": ["Python", "python", "Kubernetes", "Python "]
              }
            ]
          }
        </script>
      </head>
    </html>
    """
    actor_input = parse_actor_input({"username": "https://www.linkedin.com/in/rohan-verma"})
    ident = normalize_profile_identifier(actor_input.username)
    payload = RawProfilePayload(source_name="authorized_html", content_type="html", raw_html=html)

    parsed = parse_raw_payload(payload, ident)
    record = normalize_profile(ident, parsed, actor_input, "authorized_html")

    assert record.fullName == "Rohan Verma"
    assert record.headline == "Staff Engineer"
    assert record.about == "Distributed systems builder."
    assert record.skills == ["Python", "Kubernetes"]


def test_html_without_profile_signals_raises_parsing_error() -> None:
    ident = normalize_profile_identifier("example-user")
    payload = RawProfilePayload(
        source_name="authorized_html",
        content_type="html",
        raw_html="<html><body><p>Nothing useful here</p></body></html>",
    )
    with pytest.raises(ParsingError):
        parse_raw_payload(payload, ident)
