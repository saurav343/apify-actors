"""Main Apify Actor entrypoint and reusable profile extraction pipeline."""

from __future__ import annotations

import os
from typing import Any

from apify import Actor

from src.core.errors import ActorError
from src.core.logging import configure_logger, redact_secrets
from src.models.profile import ProfileRecord, parse_actor_input
from src.normalizers.profile_normalizer import normalize_profile
from src.parsers.profile_parser import parse_raw_payload
from src.sources.base import ProfileSource
from src.sources.registry import resolve_profile_source
from src.validators.profile_identifier import normalize_profile_identifier

logger = configure_logger("actor01.main")


async def extract_profile_record(
    raw_input: dict[str, Any],
    *,
    source_override: ProfileSource | None = None,
) -> ProfileRecord:
    """Validate input, acquire authorized raw payload, parse, and normalize."""
    actor_input = parse_actor_input(raw_input)
    identifier = normalize_profile_identifier(actor_input.username)
    source = source_override or resolve_profile_source(actor_input)

    raw_payload = await source.fetch(identifier)
    parsed = parse_raw_payload(raw_payload, identifier)
    return normalize_profile(
        identifier=identifier,
        parsed=parsed,
        actor_input=actor_input,
        source_name=raw_payload.source_name,
    )


async def main() -> None:
    """Run the Apify Actor lifecycle."""
    async with Actor:
        raw_input = await Actor.get_input() or {}
        secret_token = (
            raw_input.get("linkedinAccessToken")
            if isinstance(raw_input, dict) and isinstance(raw_input.get("linkedinAccessToken"), str)
            else None
        )
        env_token = os.getenv("LINKEDIN_ACCESS_TOKEN")
        extra_secrets = tuple(tok for tok in (secret_token, env_token) if tok)

        try:
            await Actor.set_status_message("Validating profile identifier and authorized source...")
            record = await extract_profile_record(raw_input)
            await Actor.push_data(record.model_dump(mode="json"))
            await Actor.set_status_message(
                f"Extracted profile '{record.username}' via '{record.source}'."
            )
            Actor.log.info(
                f"Saved profile record for '{record.username}' using source '{record.source}'."
            )
        except ActorError as exc:
            safe_message = redact_secrets(exc.message, extra_secrets=extra_secrets)
            Actor.log.error(f"[{exc.code}] {safe_message}")
            await Actor.fail(status_message=f"[{exc.code}] {safe_message}")
        except Exception as exc:  # pragma: no cover - defensive boundary
            safe_message = redact_secrets(str(exc), extra_secrets=extra_secrets)
            logger.exception("Unexpected error during Actor execution")
            await Actor.fail(status_message=f"Unexpected Actor failure: {safe_message}")
