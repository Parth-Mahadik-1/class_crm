from flask import jsonify


class AppError(Exception):
    """Base structured JSON application error."""

    def __init__(
        self,
        message: str,
        status_code: int = 400,
        code: str = "BAD_REQUEST",
        details: dict | None = None,
    ) -> None:
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.code = code
        self.details = details


class ValidationError(AppError):
    def __init__(
        self,
        message: str = "Validation failed.",
        details: dict | None = None,
    ) -> None:
        super().__init__(message, status_code=422, code="VALIDATION_ERROR", details=details)


class UnauthorizedError(AppError):
    def __init__(
        self,
        message: str = "Authentication required.",
        code: str = "UNAUTHORIZED",
    ) -> None:
        super().__init__(message, status_code=401, code=code)


class ForbiddenError(AppError):
    def __init__(
        self,
        message: str = "You do not have permission to perform this action.",
        code: str = "FORBIDDEN",
    ) -> None:
        super().__init__(message, status_code=403, code=code)


class NotFoundError(AppError):
    def __init__(
        self,
        message: str = "Resource not found.",
        code: str = "NOT_FOUND",
    ) -> None:
        super().__init__(message, status_code=404, code=code)


class ConflictError(AppError):
    def __init__(
        self,
        message: str = "Resource already exists.",
        code: str = "CONFLICT",
    ) -> None:
        super().__init__(message, status_code=409, code=code)


def error_response(
    message: str,
    status_code: int,
    code: str,
    details: dict | None = None,
):
    payload: dict = {"error": {"code": code, "message": message}}
    if details:
        payload["error"]["details"] = details
    return jsonify(payload), status_code
