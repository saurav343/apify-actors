"""Structured exception hierarchy for Apify Actors."""


class ActorError(Exception):
    """Base exception for all predictable Actor errors."""

    def __init__(self, message: str, *, code: str = "ACTOR_ERROR") -> None:
        super().__init__(message)
        self.message = message
        self.code = code


class ValidationError(ActorError):
    """Raised when user input or identifier validation fails."""

    def __init__(self, message: str) -> None:
        super().__init__(message, code="VALIDATION_ERROR")


class SourceUnavailableError(ActorError):
    """Raised when no authorized data source is available or configured."""

    def __init__(self, message: str) -> None:
        super().__init__(message, code="SOURCE_UNAVAILABLE")


class UnauthorizedSourceError(ActorError):
    """Raised when an authorized source rejects credentials or lacks permission."""

    def __init__(self, message: str) -> None:
        super().__init__(message, code="UNAUTHORIZED_SOURCE")


class SourceNotFoundError(ActorError):
    """Raised when the requested profile does not exist in the authorized source."""

    def __init__(self, message: str) -> None:
        super().__init__(message, code="SOURCE_NOT_FOUND")


class ParsingError(ActorError):
    """Raised when raw HTML/JSON payload cannot be parsed safely."""

    def __init__(self, message: str) -> None:
        super().__init__(message, code="PARSING_ERROR")


class ProfileIdentityMismatchError(ParsingError):
    """Raised when parsed profile data belongs to a different profile than requested."""

    def __init__(self, expected: str, actual: str) -> None:
        super().__init__(
            f"Profile identity mismatch: requested '{expected}', "
            f"but authorized payload belongs to '{actual}'."
        )
        self.code = "IDENTITY_MISMATCH"
        self.expected = expected
        self.actual = actual
