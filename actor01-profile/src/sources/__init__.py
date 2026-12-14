"""Authorized profile data sources."""

from src.sources.base import PayloadKind, ProfileSource, RawProfilePayload
from src.sources.fixture_source import FixtureProfileSource
from src.sources.html_source import AuthorizedHtmlSource
from src.sources.linkedin_oauth import LinkedInOAuthProfileSource
from src.sources.registry import resolve_profile_source

__all__ = [
    "AuthorizedHtmlSource",
    "FixtureProfileSource",
    "LinkedInOAuthProfileSource",
    "PayloadKind",
    "ProfileSource",
    "RawProfilePayload",
    "resolve_profile_source",
]
