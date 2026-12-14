"""Async retry utility with exponential backoff for transient errors."""

from __future__ import annotations

import asyncio
from collections.abc import Awaitable, Callable


async def retry_async[T](
    operation: Callable[[], Awaitable[T]],
    *,
    max_attempts: int = 3,
    base_delay_seconds: float = 0.5,
    retryable_exceptions: tuple[type[Exception], ...] = (TimeoutError, ConnectionError),
    should_retry: Callable[[Exception], bool] | None = None,
) -> T:
    """Execute an async callable with bounded exponential backoff."""
    if max_attempts < 1:
        raise ValueError("max_attempts must be >= 1")

    last_error: Exception | None = None
    for attempt in range(1, max_attempts + 1):
        try:
            return await operation()
        except retryable_exceptions as exc:
            last_error = exc
            if attempt >= max_attempts:
                break
            if should_retry is not None and not should_retry(exc):
                break
            delay = base_delay_seconds * (2 ** (attempt - 1))
            await asyncio.sleep(delay)

    assert last_error is not None
    raise last_error
