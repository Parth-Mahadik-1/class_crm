import sqlalchemy as sa
from flask import Response
from flask_jwt_extended import create_access_token, set_access_cookies, unset_jwt_cookies
from werkzeug.security import check_password_hash, generate_password_hash

from app.extensions import db
from app.models import User
from app.utils.errors import AppError, ConflictError, ForbiddenError, UnauthorizedError

# Used when login_id is unknown so password verification timing stays uniform.
_DUMMY_PASSWORD_HASH = generate_password_hash("dummy-timing-guard-password")


def serialize_user(user: User) -> dict:
    """Serialize safe user fields only; never return password hashes or token versions."""
    full_name = user.login_id
    email = None
    code = None

    if user.role == "admin" and user.admin_profile is not None:
        full_name = user.admin_profile.full_name
        email = user.admin_profile.email
    elif user.role == "student" and user.student is not None:
        full_name = user.student.full_name
        email = user.student.email
        code = user.student.student_code
    elif user.role == "staff" and user.staff is not None:
        full_name = user.staff.full_name
        email = user.staff.email
        code = user.staff.staff_code

    return {
        "id": str(user.id),
        "login_id": user.login_id,
        "role": user.role,
        "is_active": user.is_active,
        "must_change_password": user.must_change_password,
        "full_name": full_name,
        "email": email,
        "code": code,
        "created_at": user.created_at.isoformat() if user.created_at else None,
        "updated_at": user.updated_at.isoformat() if user.updated_at else None,
    }


def serialize_user_profile(user: User) -> dict:
    """Serialize read-only profile details for the authenticated user."""
    base = serialize_user(user)
    if user.role == "student" and user.student is not None:
        s = user.student
        return {
            **base,
            "date_of_birth": s.date_of_birth.isoformat() if s.date_of_birth else None,
            "gender": s.gender,
            "contact_number": s.contact_number,
            "address": s.address,
            "standard_name": s.standard.name if s.standard else None,
            "batch_name": s.batch.name if s.batch else None,
        }
    if user.role == "staff" and user.staff is not None:
        st = user.staff
        return {
            **base,
            "date_of_birth": st.date_of_birth.isoformat() if st.date_of_birth else None,
            "gender": st.gender,
            "contact_number": st.contact_number,
            "address": st.address,
            "designation": st.designation,
        }
    return base


def authenticate_user(login_id: str, password: str) -> User:
    """Authenticate a user by case-insensitive login_id and password."""
    user = db.session.execute(
        sa.select(User).where(sa.func.lower(User.login_id) == login_id.lower())
    ).scalar_one_or_none()

    if user is None:
        check_password_hash(_DUMMY_PASSWORD_HASH, password)
        raise UnauthorizedError("Invalid login ID or password.", code="INVALID_CREDENTIALS")

    if not user.check_password(password):
        raise UnauthorizedError("Invalid login ID or password.", code="INVALID_CREDENTIALS")

    if not user.is_active:
        raise ForbiddenError(
            "Your account is deactivated. Please contact an administrator.",
            code="ACCOUNT_DEACTIVATED",
        )

    return user


def issue_auth_cookies(response: Response, user: User) -> None:
    """Issue a new JWT HttpOnly cookie and CSRF cookie bound to the user's current token_version."""
    access_token = create_access_token(
        identity=str(user.id),
        additional_claims={"role": user.role, "tv": user.token_version},
    )
    set_access_cookies(response, access_token)


def clear_auth_cookies(response: Response) -> None:
    unset_jwt_cookies(response)


def change_user_password(user: User, current_password: str, new_password: str) -> User:
    """Verify current password, update hash, clear must_change_password, and rotate token_version."""
    if not user.check_password(current_password):
        raise AppError(
            "Current password is incorrect.",
            status_code=400,
            code="INVALID_CURRENT_PASSWORD",
        )

    user.set_password(new_password)
    user.must_change_password = False
    user.token_version += 1
    db.session.commit()
    return user


def change_admin_login_id(
    user: User, current_password: str, new_login_id: str
) -> User:
    """Verify current password, enforce uniqueness, update admin login_id, and rotate sessions."""
    if not user.check_password(current_password):
        raise AppError(
            "Current password is incorrect.",
            status_code=400,
            code="INVALID_CURRENT_PASSWORD",
        )

    normalized = new_login_id.strip().lower()
    if normalized == user.login_id.lower():
        raise AppError(
            "New Login ID must be different from your current Login ID.",
            status_code=422,
            code="VALIDATION_ERROR",
            details={"login_id": "Enter a different Login ID."},
        )

    duplicate = db.session.execute(
        sa.select(User.id).where(
            sa.func.lower(User.login_id) == normalized,
            User.id != user.id,
        )
    ).scalar_one_or_none()
    if duplicate is not None:
        raise ConflictError(f"Login ID '{normalized}' is already in use.")

    user.login_id = normalized
    user.token_version += 1
    db.session.commit()
    return user
