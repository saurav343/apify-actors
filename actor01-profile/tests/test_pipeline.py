"""Integration tests for end-to-end extraction pipeline and Apify Actor SDK."""

from __future__ import annotations

import json
from pathlib import Path

import httpx
import pytest

from src.core.errors import ProfileIdentityMismatchError, UnauthorizedSourceError
from src.main import extract_profile_record, main
from src.sources.linkedin_oauth import LinkedInOAuthProfileSource

pytestmark = pytest.mark.integration


async def test_pipeline_authorized_html_end_to_end() -> None:
    html = """
    <html>
      <head>
        <script type="application/ld+json">
          {
            "@type": "Person",
            "name": "Kiran Rao",
            "jobTitle": "Data Engineer",
            "url": "https://www.linkedin.com/in/kiran-rao/"
          }
        </script>
      </head>
    </html>
    """
    record = await extract_profile_record(
        {
            "username": "https://www.linkedin.com/in/kiran-rao/",
            "sourceHtml": html,
            "includeEmail": True,
            "consentedEmail": "kiran@example.com",
        }
    )
    assert record.username == "kiran-rao"
    assert record.fullName == "Kiran Rao"
    assert record.headline == "Data Engineer"
    assert record.email == "kiran@example.com"
    assert record.source == "authorized_html"
    assert record.status == "success"


async def test_pipeline_linkedin_oauth_end_to_end() -> None:
    def handler(_: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json={
                "sub": "ACoAAOAuthMember01",
                "name": "Meera Nair",
                "given_name": "Meera",
                "family_name": "Nair",
                "email": "meera@example.com",
                "picture": "https://example.com/meera.jpg",
                "locale": {"country": "India", "language": "English"},
            },
        )

    source = LinkedInOAuthProfileSource(
        "test-oauth-token-1234", transport=httpx.MockTransport(handler)
    )
    record = await extract_profile_record(
        {
            "username": "ACoAAOAuthMember01",
            "includeEmail": True,
            "dataSource": "linkedin_oauth",
        },
        source_override=source,
    )
    assert record.identifierType == "urn"
    assert record.urn == "ACoAAOAuthMember01"
    assert record.fullName == "Meera Nair"
    assert record.email == "meera@example.com"
    assert record.location == "India"
    assert [lang.name for lang in record.languages] == ["English"]
    assert record.source == "linkedin_oauth"


async def test_apify_actor_lifecycle_local_storage(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Verify full `async with Actor` lifecycle writes expected JSON to local dataset."""
    storage_dir = tmp_path / "storage"
    kv_dir = storage_dir / "key_value_stores" / "default"
    kv_dir.mkdir(parents=True, exist_ok=True)
    (kv_dir / "INPUT.json").write_text(
        json.dumps(
            {
                "username": "example-user",
                "includeEmail": False,
                "dataSource": "fixture",
            }
        ),
        encoding="utf-8",
    )

    monkeypatch.setenv("APIFY_LOCAL_STORAGE_DIR", str(storage_dir))
    monkeypatch.setenv("APIFY_TOKEN", "")
    monkeypatch.delenv("APIFY_IS_AT_HOME", raising=False)

    with pytest.raises(SystemExit) as exc_info:
        await main()
    assert exc_info.value.code == 0

    dataset_dir = storage_dir / "datasets" / "default"
    item_files = sorted(p for p in dataset_dir.glob("*.json") if p.name != "__metadata__.json")
    assert len(item_files) == 1

    saved = json.loads(item_files[0].read_text(encoding="utf-8"))
    assert saved["username"] == "example-user"
    assert saved["fullName"] == "Aarav Sharma"
    assert saved["email"] is None
    assert saved["source"] == "fixture"
    assert saved["status"] == "success"


async def test_oauth_pipeline_rejects_identity_mismatch_and_unverified_email() -> None:
    def handler(_: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json={
                "sub": "ACoAAAuthenticated01",
                "name": "Meera Nair",
                "email": "unverified@example.com",
                "email_verified": False,
            },
        )

    source = LinkedInOAuthProfileSource(
        "test-oauth-token-1234", transport=httpx.MockTransport(handler)
    )

    with pytest.raises(ProfileIdentityMismatchError):
        await extract_profile_record(
            {"username": "ACoAADifferentUser02", "dataSource": "linkedin_oauth"},
            source_override=source,
        )

    with pytest.raises(UnauthorizedSourceError):
        await extract_profile_record(
            {"username": "someone-else", "dataSource": "linkedin_oauth"},
            source_override=source,
        )

    record = await extract_profile_record(
        {
            "username": "ACoAAAuthenticated01",
            "includeEmail": True,
            "dataSource": "linkedin_oauth",
        },
        source_override=source,
    )
    assert record.email is None
