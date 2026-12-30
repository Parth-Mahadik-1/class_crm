from datetime import date
import uuid

import sqlalchemy as sa
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import joinedload

from app.extensions import db
from app.models import Batch, Standard, Student, User
from app.services.credential_service import (
    create_account_and_profile,
    preview_next_account_code,
    reset_user_temporary_password,
    set_user_active_status,
    update_user_login_and_status,
)
from app.services.history_service import get_latest_undoable_entry, record_change
from app.services.notification_service import notify_admins_account_created
from app.utils.errors import ConflictError, NotFoundError, ValidationError
from app.utils.pagination import paginate_select


def _student_snapshot(student: Student) -> dict:
    return {
        "student_code": student.student_code,
        "full_name": student.full_name,
        "date_of_birth": student.date_of_birth.isoformat() if student.date_of_birth else None,
        "gender": student.gender,
        "contact_number": student.contact_number,
        "email": student.email,
        "address": student.address,
        "standard_id": str(student.standard_id),
        "batch_id": str(student.batch_id),
        "login_id": student.user.login_id,
        "is_active": student.user.is_active,
    }


def serialize_student(student: Student) -> dict:
    return {
        "id": str(student.id),
        "user_id": str(student.user_id),
        "student_code": student.student_code,
        "full_name": student.full_name,
        "login_id": student.user.login_id,
        "date_of_birth": student.date_of_birth.isoformat() if student.date_of_birth else None,
        "gender": student.gender,
        "contact_number": student.contact_number,
        "email": student.email,
        "address": student.address,
        "standard_id": str(student.standard_id),
        "standard_name": student.standard.name if student.standard else None,
        "batch_id": str(student.batch_id),
        "batch_name": student.batch.name if student.batch else None,
        "is_active": student.user.is_active,
        "must_change_password": student.user.must_change_password,
        "created_at": student.created_at.isoformat() if student.created_at else None,
        "updated_at": student.updated_at.isoformat() if student.updated_at else None,
    }


def _validate_standard_and_batch(
    standard_id: uuid.UUID,
    batch_id: uuid.UUID,
    *,
    existing_standard_id: uuid.UUID | None = None,
    existing_batch_id: uuid.UUID | None = None,
) -> tuple[Standard, Batch]:
    standard = db.session.get(Standard, standard_id)
    if standard is None:
        raise NotFoundError("Selected standard was not found.")

    batch = db.session.get(Batch, batch_id)
    if batch is None:
        raise NotFoundError("Selected batch was not found.")

    if batch.standard_id != standard.id:
        raise ValidationError(
            "Selected batch does not belong to the selected standard.",
            details={"batch_id": "Batch must belong to the selected standard."},
        )

    if not standard.is_active and standard.id != existing_standard_id:
        raise ValidationError(
            "Selected standard is inactive.",
            details={"standard_id": "Select an active standard."},
        )

    if not batch.is_active and batch.id != existing_batch_id:
        raise ValidationError(
            "Selected batch is inactive.",
            details={"batch_id": "Select an active batch."},
        )

    return standard, batch


def next_student_code_preview() -> dict[str, str]:
    return preview_next_account_code(Student.student_code, "STU")


def list_students(
    *,
    search: str | None = None,
    standard_id: uuid.UUID | None = None,
    batch_id: uuid.UUID | None = None,
    status: str | None = None,
    page: int = 1,
    per_page: int = 10,
) -> tuple[list[dict], dict]:
    if standard_id is not None and db.session.get(Standard, standard_id) is None:
        raise NotFoundError("Standard not found.")
    if batch_id is not None:
        batch_row = db.session.get(Batch, batch_id)
        if batch_row is None:
            raise NotFoundError("Batch not found.")
        if standard_id is not None and batch_row.standard_id != standard_id:
            raise NotFoundError("Batch not found under the selected standard.")

    stmt = (
        sa.select(Student)
        .join(Student.user)
        .options(
            joinedload(Student.user),
            joinedload(Student.standard),
            joinedload(Student.batch),
        )
        .order_by(Student.created_at.desc(), Student.student_code.asc())
    )

    if search:
        pattern = f"%{search.strip().lower()}%"
        stmt = stmt.where(
            sa.or_(
                sa.func.lower(Student.full_name).like(pattern),
                sa.func.lower(Student.student_code).like(pattern),
                sa.func.lower(User.login_id).like(pattern),
            )
        )

    if standard_id is not None:
        stmt = stmt.where(Student.standard_id == standard_id)
    if batch_id is not None:
        stmt = stmt.where(Student.batch_id == batch_id)
    if status == "active":
        stmt = stmt.where(User.is_active.is_(True))
    elif status == "inactive":
        stmt = stmt.where(User.is_active.is_(False))

    rows, pagination = paginate_select(stmt, page=page, per_page=per_page)
    return [serialize_student(row[0]) for row in rows], pagination


def get_student_by_id(student_id: uuid.UUID) -> Student:
    stmt = (
        sa.select(Student)
        .where(Student.id == student_id)
        .options(
            joinedload(Student.user),
            joinedload(Student.standard),
            joinedload(Student.batch),
        )
    )
    student = db.session.execute(stmt).scalar_one_or_none()
    if student is None:
        raise NotFoundError("Student account not found.")
    return student


def create_student(data: dict, actor_id: uuid.UUID | None = None) -> tuple[dict, dict]:
    standard, batch = _validate_standard_and_batch(data["standard_id"], data["batch_id"])

    def _build_student(user: User, code_value: str) -> Student:
        student_id = uuid.uuid4()
        student = Student(
            id=student_id,
            user_id=user.id,
            student_code=code_value,
            full_name=data["full_name"],
            date_of_birth=data["date_of_birth"],
            gender=data["gender"],
            contact_number=data["contact_number"],
            email=data["email"],
            address=data["address"],
            standard_id=standard.id,
            batch_id=batch.id,
        )
        record_change(
            entity_type="student",
            entity_id=student_id,
            action="create",
            old_values=None,
            new_values={
                "student_code": code_value,
                "full_name": data["full_name"],
                "date_of_birth": data["date_of_birth"],
                "gender": data["gender"],
                "contact_number": data["contact_number"],
                "email": data["email"],
                "address": data["address"],
                "standard_id": str(standard.id),
                "batch_id": str(batch.id),
                "login_id": user.login_id,
                "is_active": data["is_active"],
            },
            changed_by=actor_id,
        )
        notify_admins_account_created(
            created_user_id=user.id,
            role="student",
            full_name=data["full_name"],
            code=code_value,
            login_id=user.login_id,
        )
        return student

    student, temp_password = create_account_and_profile(
        role="student",
        prefix="STU",
        code_column=Student.student_code,
        explicit_code=data["student_code"],
        explicit_login_id=data["login_id"],
        is_active=data["is_active"],
        manual_password=data["manual_password"],
        build_profile=_build_student,
    )
    loaded = get_student_by_id(student.id)  # type: ignore[attr-defined]
    return serialize_student(loaded), {
        "login_id": loaded.user.login_id,
        "temporary_password": temp_password,
    }


def update_student(
    student_id: uuid.UUID,
    data: dict,
    actor_id: uuid.UUID | None = None,
) -> dict:
    student = get_student_by_id(student_id)
    standard, batch = _validate_standard_and_batch(
        data["standard_id"],
        data["batch_id"],
        existing_standard_id=student.standard_id,
        existing_batch_id=student.batch_id,
    )

    if data["student_code"].upper() != student.student_code.upper():
        dup = db.session.execute(
            sa.select(Student.id).where(
                sa.func.upper(Student.student_code) == data["student_code"].upper(),
                Student.id != student.id,
            )
        ).scalar_one_or_none()
        if dup is not None:
            raise ConflictError(f"Student ID '{data['student_code']}' is already in use.")

    old_vals = _student_snapshot(student)

    update_user_login_and_status(
        student.user,
        login_id=data["login_id"],
        is_active=data["is_active"],
    )

    student.student_code = data["student_code"]
    student.full_name = data["full_name"]
    student.date_of_birth = data["date_of_birth"]
    student.gender = data["gender"]
    student.contact_number = data["contact_number"]
    student.email = data["email"]
    student.address = data["address"]
    student.standard_id = standard.id
    student.batch_id = batch.id

    new_vals = _student_snapshot(student)

    try:
        if old_vals != new_vals:
            record_change(
                entity_type="student",
                entity_id=student.id,
                action="update",
                old_values=old_vals,
                new_values=new_vals,
                changed_by=actor_id,
            )
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        raise ConflictError("Student ID or Login ID already exists.")

    return serialize_student(get_student_by_id(student.id))


def update_student_status(
    student_id: uuid.UUID,
    is_active: bool,
    actor_id: uuid.UUID | None = None,
) -> dict:
    student = get_student_by_id(student_id)
    old_vals = _student_snapshot(student)
    if student.user.is_active != is_active:
        record_change(
            entity_type="student",
            entity_id=student.id,
            action="activate" if is_active else "deactivate",
            old_values=old_vals,
            new_values={**old_vals, "is_active": is_active},
            changed_by=actor_id,
        )
    set_user_active_status(student.user, is_active)
    return serialize_student(get_student_by_id(student.id))


def reset_student_password(student_id: uuid.UUID) -> tuple[dict, dict]:
    student = get_student_by_id(student_id)
    temp_password = reset_user_temporary_password(student.user)
    loaded = get_student_by_id(student.id)
    return serialize_student(loaded), {
        "login_id": loaded.user.login_id,
        "temporary_password": temp_password,
    }


def undo_student(
    student_id: uuid.UUID,
    actor_id: uuid.UUID | None = None,
) -> dict:
    student = get_student_by_id(student_id)
    entry = get_latest_undoable_entry("student", student.id)
    prev = entry.old_values or {}

    target_code = str(prev.get("student_code", student.student_code)).upper()
    target_login = str(prev.get("login_id", student.user.login_id)).lower()
    target_std_id = uuid.UUID(str(prev.get("standard_id", student.standard_id)))
    target_batch_id = uuid.UUID(str(prev.get("batch_id", student.batch_id)))
    target_active = bool(prev.get("is_active", student.user.is_active))
    raw_dob = prev.get("date_of_birth")
    target_dob = date.fromisoformat(raw_dob) if isinstance(raw_dob, str) and raw_dob else None

    if target_code != student.student_code.upper():
        dup = db.session.execute(
            sa.select(Student.id).where(
                sa.func.upper(Student.student_code) == target_code,
                Student.id != student.id,
            )
        ).scalar_one_or_none()
        if dup is not None:
            raise ConflictError(
                f"Cannot undo: Student ID '{target_code}' is already in use."
            )

    _validate_standard_and_batch(
        target_std_id,
        target_batch_id,
        existing_standard_id=target_std_id,
        existing_batch_id=target_batch_id,
    )

    current_vals = _student_snapshot(student)

    update_user_login_and_status(
        student.user,
        login_id=target_login,
        is_active=target_active,
    )

    student.student_code = target_code
    student.full_name = str(prev.get("full_name", student.full_name))
    student.date_of_birth = target_dob
    student.gender = prev.get("gender")
    student.contact_number = str(prev.get("contact_number", student.contact_number))
    student.email = prev.get("email")
    student.address = prev.get("address")
    student.standard_id = target_std_id
    student.batch_id = target_batch_id

    reverted_vals = _student_snapshot(student)
    record_change(
        entity_type="student",
        entity_id=student.id,
        action="undo",
        old_values=current_vals,
        new_values=reverted_vals,
        changed_by=actor_id,
    )
    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        raise ConflictError("Cannot undo due to a uniqueness or batch constraint conflict.")

    return serialize_student(get_student_by_id(student.id))
