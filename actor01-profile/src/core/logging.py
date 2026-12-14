"""Logging setup and secret redaction utilities."""

from __future__ import annotations

import logging
import os
import re

_SECRET_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(r"(Bearer\s+)[A-Za-z0-9._\-~+/]+=*", re.IGNORECASE),
    re.compile(
        r"((?:access_token|api_key|token)[\"']?\s*[:=]\s*[\"']?)[A-Za-z0-9._\-~+/]{8,}",
        re.IGNORECASE,
    ),
)


def redact_secrets(text: str, extra_secrets: tuple[str, ...] = ()) -> str:
    """Mask bearer tokens, secret fields, and explicitly passed secret values."""
    masked = text
    for secret in extra_secrets:
        if secret and len(secret) >= 4:
            masked = masked.replace(secret, "***REDACTED***")
    for pattern in _SECRET_PATTERNS:
        masked = pattern.sub(r"\1***REDACTED***", masked)
    return masked


def configure_logger(name: str = "actor01") -> logging.Logger:
    """Return a configured standard logger respecting APIFY_LOG_LEVEL."""
    logger = logging.getLogger(name)
    if not logger.handlers:
        handler = logging.StreamHandler()
        formatter = logging.Formatter(
            "%(asctime)s [%(levelname)s] %(name)s: %(message)s"
        )
        handler.setFormatter(formatter)
        logger.addHandler(handler)

    level_name = os.getenv("APIFY_LOG_LEVEL", "INFO").upper()
    level = getattr(logging, level_name, logging.INFO)
    logger.setLevel(level)
    return logger
