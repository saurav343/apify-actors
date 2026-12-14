"""Data-source resolution registry."""

from __future__ import annotations

from src.core.errors import SourceUnavailableError, ValidationError
from src.models.profile import ActorInput
from src.sources.base import ProfileSource
from src.sources.fixture_source import FixtureProfileSource
from src.sources.html_source import AuthorizedHtmlSource
from src.sources.linkedin_oauth import LinkedInOAuthProfileSource


def resolve_profile_source(actor_input: ActorInput) -> ProfileSource:
    """Resolve the appropriate authorized data source for the given Actor input."""
    mode = actor_input.dataSource

    if mode == "authorized_html":
        if not actor_input.sourceHtml:
            raise ValidationError(
                "'sourceHtml' is required when dataSource is 'authorized_html'."
            )
        return AuthorizedHtmlSource(actor_input.sourceHtml)

    if mode == "linkedin_oauth":
        return LinkedInOAuthProfileSource(actor_input.linkedinAccessToken)

    if mode == "fixture":
        return FixtureProfileSource()

    # mode == "auto"
    if actor_input.sourceHtml:
        return AuthorizedHtmlSource(actor_input.sourceHtml)

    if actor_input.allowFixtureFallback:
        return FixtureProfileSource()

    raise SourceUnavailableError(
        "No authorized live LinkedIn data source is configured. Supply 'sourceHtml' "
        "(authorized HTML), configure 'linkedin_oauth' with LINKEDIN_ACCESS_TOKEN "
        "for self-profile access, or set 'dataSource=\"fixture\"' / "
        "'allowFixtureFallback=true' for offline synthetic fixture testing."
    )
