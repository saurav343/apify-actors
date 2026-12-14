"""Official LinkedIn OAuth 2.0 authenticated-member profile source."""

from __future__ import annotations

import os
from typing import Any

import httpx

from src.core.errors import (
    SourceUnavailableError,
    UnauthorizedSourceError,
)
from src.core.retry import retry_async
from src.sources.base import RawProfilePayload
from src.validators.profile_identifier import ProfileIdentifier

LINKEDIN_USERINFO_URL = "https://api.linkedin.com/v2/userinfo"


class _TransientHttpError(Exception):
    """Internal marker for retryable HTTP 429/5xx responses."""

    def __init__(self, status_code: int, detail: str) -> None:
        super().__init__(f"HTTP {status_code}: {detail}")
        self.status_code = status_code


class LinkedInOAuthProfileSource:
    """Fetches basic identity data for the OAuth-authenticated member only.

    Note: LinkedIn's self-serve OpenID Connect / Profile API only authorizes access
    to the currently authenticated member who granted consent, not arbitrary other
    LinkedIn profiles.
    """

    name = "linkedin_oauth"

    def __init__(
        self,
        access_token: str | None = None,
        *,
        timeout_seconds: float = 15.0,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        resolved = access_token or os.getenv("LINKEDIN_ACCESS_TOKEN")
        if not resolved or not resolved.strip():
            raise UnauthorizedSourceError(
                "LinkedIn OAuth source requires 'linkedinAccessToken' input or "
                "LINKEDIN_ACCESS_TOKEN environment variable."
            )
        self._access_token = resolved.strip()
        self._timeout_seconds = timeout_seconds
        self._transport = transport

    async def fetch(self, identifier: ProfileIdentifier) -> RawProfilePayload:
        headers = {
            "Authorization": f"Bearer {self._access_token}",
            "Accept": "application/json",
        }
        timeout = httpx.Timeout(self._timeout_seconds, connect=5.0)

        try:
            async with httpx.AsyncClient(
                timeout=timeout,
                transport=self._transport,
            ) as client:

                async def _request() -> dict[str, Any]:
                    response = await client.get(LINKEDIN_USERINFO_URL, headers=headers)

                    if response.status_code in (401, 403):
                        raise UnauthorizedSourceError(
                            "LinkedIn OAuth rejected the access token or required scopes "
                            "(HTTP 401/403)."
                        )
                    if response.status_code == 429 or response.status_code >= 500:
                        raise _TransientHttpError(
                            response.status_code,
                            "LinkedIn API transient rate limit or server error.",
                        )
                    if response.status_code >= 400:
                        raise SourceUnavailableError(
                            f"LinkedIn API returned HTTP {response.status_code}."
                        )

                    data = response.json()
                    if not isinstance(data, dict):
                        raise SourceUnavailableError(
                            "LinkedIn API returned unexpected JSON structure."
                        )
                    return data

                payload = await retry_async(
                    _request,
                    max_attempts=3,
                    base_delay_seconds=0.5,
                    retryable_exceptions=(
                        _TransientHttpError,
                        httpx.TimeoutException,
                        httpx.NetworkError,
                    ),
                )
        except _TransientHttpError as exc:
            raise SourceUnavailableError(str(exc)) from exc
        except (httpx.TimeoutException, httpx.NetworkError) as exc:
            raise SourceUnavailableError(
                f"Network error contacting LinkedIn OAuth API: {type(exc).__name__}"
            ) from exc

        return RawProfilePayload(
            source_name=self.name,
            content_type="json",
            raw_json=payload,
            metadata={"identifier": identifier.normalized_id},
        )
