import re
from typing import Callable

import sqlalchemy as sa
from sqlalchemy.exc import IntegrityError

from app.extensions import db
from app.models import User
from app.utils.errors import ConflictError
from app.utils.security import generate_temporary_password

_MAX_CODE_RETRIES = 6


def _extract_sequence_number(code: str, prefix: str) -> int:
    match = re.match(rf"^{re.escape(prefix)}-(\d+)$", code.upper())
    return int(match.group(1)) if match else 0


def preview_next_account_code(code_column, prefix: str) -> dict[str, str]:
    """Compute the next sequential account code (e.g. STU-0001) and default login_id."""
    existing_codes = db.session.execute(
        sa.select(code_column).where(code_column.ilike(f"{prefix}-%"))
    ).scalars().all()
    existing_logins = db.session.execute(
        sa.select(User.login_id).where(sa.func.lower(User.login_id).ilike(f"{prefix.lower()}-%"))
    ).scalars().all()

    highest = 0
    for code in existing_codes:
        highest = max(highest, _extract_sequence_number(code, prefix))
    for login_id in existing_logins:
        highest = max(highest, _extract_sequence_number(login_id, prefix))

    next_code = f"{prefix}-{highest + 1:04d}"
    return {"code": next_code, "login_id": next_code.lower()}


def create_account_and_profile(
    *,
    role: str,
    prefix: str,
    code_column,
    explicit_code: str | None,
    explicit_login_id: str | None,
    is_active: bool,
    manual_password: str | None,
    build_profile: Callable[[User, str], object],
) -> tuple[object, str]:
    """Create a User and linked profile in a single atomic transaction.

    Retries auto-generated code/login_id safely if concurrent requests collide.
    Raises ConflictError for explicitly supplied duplicate codes or login_ids.
    """
    auto_code = explicit_code is None
    auto_login = explicit_login_id is None
    plain_password = manual_password if manual_password else generate_temporary_password()

    attempts = _MAX_CODE_RETRIES if (auto_code or auto_login) else 1

    for attempt in range(attempts):
        generated = preview_next_account_code(code_column, prefix)
        code_value = generated["code"] if auto_code else explicit_code
        login_value = (
            code_value.lower() if (auto_login and code_value) else explicit_login_id
        )
        assert code_value is not None and login_value is not None

        # Pre-check duplicates cleanly for immediate clear messages
        dup_login = db.session.execute(
            sa.select(User.id).where(sa.func.lower(User.login_id) == login_value.lower())
        ).scalar_one_or_none()
        if dup_login is not None:
            if not auto_login:
                raise ConflictError(f"Login ID '{login_value}' is already in use.")
            continue

        dup_code = db.session.execute(
            sa.select(code_column).where(sa.func.upper(code_column) == code_value.upper())
        ).scalar_one_or_none()
        if dup_code is not None:
            if not auto_code:
                raise ConflictError(f"ID '{code_value}' is already in use.")
            continue

        user = User(
            login_id=login_value.lower(),
            role=role,
            is_active=is_active,
            must_change_password=True,
            token_version=1,
        )
        user.set_password(plain_password)

        try:
            db.session.add(user)
            db.session.flush()

            profile = build_profile(user, code_value)
            db.session.add(profile)
            db.session.commit()
            return profile, plain_password
        except IntegrityError:
            db.session.rollback()
            if (auto_code or auto_login) and attempt < attempts - 1:
                continue
            raise ConflictError("Login ID or account code already exists.")
        except Exception:
            db.session.rollback()
            raise

    raise ConflictError("Could not allocate a unique account code. Please try again.")


def update_user_login_and_status(
    user: User,
    *,
    login_id: str | None,
    is_active: bool,
) -> None:
    """Update login_id (with case-insensitive uniqueness check) and active status."""
    if login_id is not None and login_id.lower() != user.login_id.lower():
        dup = db.session.execute(
            sa.select(User.id).where(
                sa.func.lower(User.login_id) == login_id.lower(),
                User.id != user.id,
            )
        ).scalar_one_or_none()
        if dup is not None:
            raise ConflictError(f"Login ID '{login_id}' is already in use.")
        user.login_id = login_id.lower()

    if user.is_active != is_active:
        user.is_active = is_active
        if not is_active:
            user.token_version += 1


def set_user_active_status(user: User, is_active: bool) -> None:
    """Activate or deactivate an account; deactivating invalidates existing sessions."""
    user.is_active = is_active
    if not is_active:
        user.token_version += 1
    db.session.commit()


def reset_user_temporary_password(user: User) -> str:
    """Generate a new temporary password, enforce password change, and revoke old sessions."""
    temp_password = generate_temporary_password()
    user.set_password(temp_password)
    user.must_change_password = True
    user.token_version += 1
    db.session.commit()
    return temp_password
