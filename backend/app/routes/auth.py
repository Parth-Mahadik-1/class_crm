from flask import Blueprint, current_app, g, jsonify, request

from app.extensions import limiter
from app.middleware.auth import auth_required
from app.schemas.auth import validate_change_password_payload, validate_login_payload
from app.services.auth_service import (
    authenticate_user,
    change_user_password,
    clear_auth_cookies,
    issue_auth_cookies,
    serialize_user,
    serialize_user_profile,
)

auth_bp = Blueprint("auth", __name__, url_prefix="/auth")


def _login_rate_limit() -> str:
    return current_app.config.get("LOGIN_RATE_LIMIT", "10 per minute")


@auth_bp.post("/login")
@limiter.limit(_login_rate_limit)
def login():
    """Authenticate any role and set HttpOnly JWT + CSRF cookies."""
    login_id, password = validate_login_payload(request.get_json(silent=True))
    user = authenticate_user(login_id, password)

    response = jsonify({"user": serialize_user(user)})
    issue_auth_cookies(response, user)
    return response, 200


@auth_bp.post("/logout")
def logout():
    """Clear JWT and CSRF cookies."""
    response = jsonify({"message": "Signed out successfully."})
    clear_auth_cookies(response)
    return response, 200


@auth_bp.get("/me")
@auth_required(allow_password_change_pending=True)
def me():
    """Return the authenticated user's profile (allowed while must_change_password is true)."""
    return jsonify({"user": serialize_user(g.current_user)}), 200


@auth_bp.get("/profile")
@auth_required()
def profile():
    """Return full read-only profile details for the authenticated user."""
    return jsonify({"profile": serialize_user_profile(g.current_user)}), 200


@auth_bp.post("/change-password")
@limiter.limit(_login_rate_limit)
@auth_required(allow_password_change_pending=True)
def change_password():
    """Update password, clear must_change_password, rotate token_version, and issue fresh cookies."""
    current_password, new_password = validate_change_password_payload(
        request.get_json(silent=True)
    )
    user = change_user_password(g.current_user, current_password, new_password)

    response = jsonify(
        {
            "user": serialize_user(user),
            "message": "Password changed successfully.",
        }
    )
    issue_auth_cookies(response, user)
    return response, 200
