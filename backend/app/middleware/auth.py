import uuid
from functools import wraps
from typing import Iterable

from flask import g
from flask_jwt_extended import get_jwt, get_jwt_identity, verify_jwt_in_request

from app.extensions import db
from app.models.user import User
from app.utils.errors import ForbiddenError, UnauthorizedError


def auth_required(
    roles: Iterable[str] | None = None,
    allow_password_change_pending: bool = False,
):
    """Verify JWT cookie + CSRF, reload user from DB, and check status, token_version, password gate, and role."""
    allowed_roles = set(roles) if roles is not None else None

    def decorator(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            verify_jwt_in_request()

            identity = get_jwt_identity()
            claims = get_jwt()

            try:
                user_id = uuid.UUID(str(identity))
            except (TypeError, ValueError):
                raise UnauthorizedError("Invalid authentication token.", code="INVALID_TOKEN")

            user = db.session.get(User, user_id, populate_existing=True)
            if user is None:
                raise UnauthorizedError("Authentication required.")

            if not user.is_active:
                raise ForbiddenError(
                    "Your account has been deactivated. Please contact an administrator.",
                    code="ACCOUNT_DEACTIVATED",
                )

            if claims.get("tv") != user.token_version:
                raise UnauthorizedError(
                    "Your session is no longer valid. Please sign in again.",
                    code="SESSION_REVOKED",
                )

            if user.must_change_password and not allow_password_change_pending:
                raise ForbiddenError(
                    "You must change your temporary password before continuing.",
                    code="PASSWORD_CHANGE_REQUIRED",
                )

            if allowed_roles is not None and user.role not in allowed_roles:
                raise ForbiddenError(
                    "You do not have permission to access this resource.",
                    code="FORBIDDEN",
                )

            g.current_user = user
            return fn(*args, **kwargs)

        return wrapper

    return decorator


def role_required(*roles: str, allow_password_change_pending: bool = False):
    """Convenience decorator enforcing one or more allowed roles."""
    return auth_required(
        roles=roles if roles else None,
        allow_password_change_pending=allow_password_change_pending,
    )
