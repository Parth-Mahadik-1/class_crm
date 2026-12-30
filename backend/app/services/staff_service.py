from datetime import date
import uuid

import sqlalchemy as sa
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import joinedload

from app.extensions import db
from app.models import Staff, User
from app.services.credential_service import (
    create_account_and_profile,
    preview_next_account_code,
    reset_user_temporary_password,
    set_user_active_status,
    update_user_login_and_status,
)
from app.services.history_service import get_latest_undoable_entry, record_change
from app.services.notification_service import notify_admins_account_created
from app.utils.errors import ConflictError, NotFoundError
from app.utils.pagination import paginate_select


def _staff_snapshot(staff: Staff) -> dict:
    return {
        "staff_code": staff.staff_code,
        "full_name": staff.full_name,
        "date_of_birth": staff.date_of_birth.isoformat() if staff.date_of_birth else None,
        "gender": staff.gender,
        "contact_number": staff.contact_number,
        "email": staff.email,
        "address": staff.address,
        "designation": staff.designation,
        "login_id": staff.user.login_id,
        "is_active": staff.user.is_active,
    }


def serialize_staff(staff: Staff) -> dict:
    return {
        "id": str(staff.id),
        "user_id": str(staff.user_id),
        "staff_code": staff.staff_code,
        "full_name": staff.full_name,
        "login_id": staff.user.login_id,
        "date_of_birth": staff.date_of_birth.isoformat() if staff.date_of_birth else None,
        "gender": staff.gender,
        "contact_number": staff.contact_number,
        "email": staff.email,
        "address": staff.address,
        "designation": staff.designation,
        "is_active": staff.user.is_active,
        "must_change_password": staff.user.must_change_password,
        "created_at": staff.created_at.isoformat() if staff.created_at else None,
        "updated_at": staff.updated_at.isoformat() if staff.updated_at else None,
    }


def next_staff_code_preview() -> dict[str, str]:
    return preview_next_account_code(Staff.staff_code, "STF")


def list_staff(
    *,
    search: str | None = None,
    status: str | None = None,
    page: int = 1,
    per_page: int = 10,
) -> tuple[list[dict], dict]:
    stmt = (
        sa.select(Staff)
        .join(Staff.user)
        .options(joinedload(Staff.user))
        .order_by(Staff.created_at.desc(), Staff.staff_code.asc())
    )

    if search:
        pattern = f"%{search.strip().lower()}%"
        stmt = stmt.where(
            sa.or_(
                sa.func.lower(Staff.full_name).like(pattern),
                sa.func.lower(Staff.staff_code).like(pattern),
                sa.func.lower(User.login_id).like(pattern),
            )
        )

    if status == "active":
        stmt = stmt.where(User.is_active.is_(True))
    elif status == "inactive":
        stmt = stmt.where(User.is_active.is_(False))

    rows, pagination = paginate_select(stmt, page=page, per_page=per_page)
    return [serialize_staff(row[0]) for row in rows], pagination


def get_staff_by_id(staff_id: uuid.UUID) -> Staff:
    stmt = (
        sa.select(Staff)
        .where(Staff.id == staff_id)
        .options(joinedload(Staff.user))
    )
    staff = db.session.execute(stmt).scalar_one_or_none()
    if staff is None:
        raise NotFoundError("Staff account not found.")
    return staff


def create_staff(data: dict, actor_id: uuid.UUID | None = None) -> tuple[dict, dict]:
    def _build_staff(user: User, code_value: str) -> Staff:
        staff_id = uuid.uuid4()
        staff = Staff(
            id=staff_id,
            user_id=user.id,
            staff_code=code_value,
            full_name=data["full_name"],
            date_of_birth=data["date_of_birth"],
            gender=data["gender"],
            contact_number=data["contact_number"],
            email=data["email"],
            address=data["address"],
            designation=data["designation"],
        )
        record_change(
            entity_type="staff",
            entity_id=staff_id,
            action="create",
            old_values=None,
            new_values={
                "staff_code": code_value,
                "full_name": data["full_name"],
                "date_of_birth": data["date_of_birth"],
                "gender": data["gender"],
                "contact_number": data["contact_number"],
                "email": data["email"],
                "address": data["address"],
                "designation": data["designation"],
                "login_id": user.login_id,
                "is_active": data["is_active"],
            },
            changed_by=actor_id,
        )
        notify_admins_account_created(
            created_user_id=user.id,
            role="staff",
            full_name=data["full_name"],
            code=code_value,
            login_id=user.login_id,
        )
        return staff

    staff, temp_password = create_account_and_profile(
        role="staff",
        prefix="STF",
        code_column=Staff.staff_code,
        explicit_code=data["staff_code"],
        explicit_login_id=data["login_id"],
        is_active=data["is_active"],
        manual_password=data["manual_password"],
        build_profile=_build_staff,
    )
    loaded = get_staff_by_id(staff.id)  # type: ignore[attr-defined]
    return serialize_staff(loaded), {
        "login_id": loaded.user.login_id,
        "temporary_password": temp_password,
    }


def update_staff(
    staff_id: uuid.UUID,
    data: dict,
    actor_id: uuid.UUID | None = None,
) -> dict:
    staff = get_staff_by_id(staff_id)

    if data["staff_code"].upper() != staff.staff_code.upper():
        dup = db.session.execute(
            sa.select(Staff.id).where(
                sa.func.upper(Staff.staff_code) == data["staff_code"].upper(),
                Staff.id != staff.id,
            )
        ).scalar_one_or_none()
        if dup is not None:
            raise ConflictError(f"Staff ID '{data['staff_code']}' is already in use.")

    old_vals = _staff_snapshot(staff)

    update_user_login_and_status(
        staff.user,
        login_id=data["login_id"],
        is_active=data["is_active"],
    )

    staff.staff_code = data["staff_code"]
    staff.full_name = data["full_name"]
    staff.date_of_birth = data["date_of_birth"]
    staff.gender = data["gender"]
    staff.contact_number = data["contact_number"]
    staff.email = data["email"]
    staff.address = data["address"]
    staff.designation = data["designation"]

    new_vals = _staff_snapshot(staff)

    try:
        if old_vals != new_vals:
            record_change(
                entity_type="staff",
                entity_id=staff.id,
                action="update",
                old_values=old_vals,
                new_values=new_vals,
                changed_by=actor_id,
            )
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        raise ConflictError("Staff ID or Login ID already exists.")

    return serialize_staff(get_staff_by_id(staff.id))


def update_staff_status(
    staff_id: uuid.UUID,
    is_active: bool,
    actor_id: uuid.UUID | None = None,
) -> dict:
    staff = get_staff_by_id(staff_id)
    old_vals = _staff_snapshot(staff)
    if staff.user.is_active != is_active:
        record_change(
            entity_type="staff",
            entity_id=staff.id,
            action="activate" if is_active else "deactivate",
            old_values=old_vals,
            new_values={**old_vals, "is_active": is_active},
            changed_by=actor_id,
        )
    set_user_active_status(staff.user, is_active)
    return serialize_staff(get_staff_by_id(staff.id))


def reset_staff_password(staff_id: uuid.UUID) -> tuple[dict, dict]:
    staff = get_staff_by_id(staff_id)
    temp_password = reset_user_temporary_password(staff.user)
    loaded = get_staff_by_id(staff.id)
    return serialize_staff(loaded), {
        "login_id": loaded.user.login_id,
        "temporary_password": temp_password,
    }


def undo_staff(
    staff_id: uuid.UUID,
    actor_id: uuid.UUID | None = None,
) -> dict:
    staff = get_staff_by_id(staff_id)
    entry = get_latest_undoable_entry("staff", staff.id)
    prev = entry.old_values or {}

    target_code = str(prev.get("staff_code", staff.staff_code)).upper()
    target_login = str(prev.get("login_id", staff.user.login_id)).lower()
    target_active = bool(prev.get("is_active", staff.user.is_active))
    raw_dob = prev.get("date_of_birth")
    target_dob = date.fromisoformat(raw_dob) if isinstance(raw_dob, str) and raw_dob else None

    if target_code != staff.staff_code.upper():
        dup = db.session.execute(
            sa.select(Staff.id).where(
                sa.func.upper(Staff.staff_code) == target_code,
                Staff.id != staff.id,
            )
        ).scalar_one_or_none()
        if dup is not None:
            raise ConflictError(
                f"Cannot undo: Staff ID '{target_code}' is already in use."
            )

    current_vals = _staff_snapshot(staff)

    update_user_login_and_status(
        staff.user,
        login_id=target_login,
        is_active=target_active,
    )

    staff.staff_code = target_code
    staff.full_name = str(prev.get("full_name", staff.full_name))
    staff.date_of_birth = target_dob
    staff.gender = prev.get("gender")
    staff.contact_number = str(prev.get("contact_number", staff.contact_number))
    staff.email = str(prev.get("email", staff.email))
    staff.address = prev.get("address")
    staff.designation = prev.get("designation")

    reverted_vals = _staff_snapshot(staff)
    record_change(
        entity_type="staff",
        entity_id=staff.id,
        action="undo",
        old_values=current_vals,
        new_values=reverted_vals,
        changed_by=actor_id,
    )
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        raise ConflictError("Cannot undo due to a uniqueness conflict.")

    return serialize_staff(get_staff_by_id(staff.id))
