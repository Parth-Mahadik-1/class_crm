import uuid

import sqlalchemy as sa
from sqlalchemy.exc import IntegrityError

from app.extensions import db
from app.models import Batch, Standard, Student
from app.services.history_service import get_latest_undoable_entry, record_change
from app.utils.errors import ConflictError, NotFoundError


def _standard_snapshot(standard: Standard) -> dict:
    return {
        "name": standard.name,
        "is_active": standard.is_active,
    }


def _batch_snapshot(batch: Batch) -> dict:
    return {
        "name": batch.name,
        "standard_id": str(batch.standard_id),
        "is_active": batch.is_active,
    }


def serialize_standard(
    standard: Standard,
    batches_count: int = 0,
    students_count: int = 0,
) -> dict:
    return {
        "id": str(standard.id),
        "name": standard.name,
        "is_active": standard.is_active,
        "batches_count": batches_count,
        "students_count": students_count,
    }


def serialize_batch(
    batch: Batch,
    standard_name: str | None = None,
    students_count: int = 0,
) -> dict:
    resolved_standard_name = standard_name
    if resolved_standard_name is None and batch.standard is not None:
        resolved_standard_name = batch.standard.name
    return {
        "id": str(batch.id),
        "name": batch.name,
        "standard_id": str(batch.standard_id),
        "standard_name": resolved_standard_name,
        "is_active": batch.is_active,
        "students_count": students_count,
    }


def _standard_counts(standard_id: uuid.UUID) -> tuple[int, int]:
    b_count = int(
        db.session.execute(
            sa.select(sa.func.count(Batch.id)).where(Batch.standard_id == standard_id)
        ).scalar_one()
    )
    s_count = int(
        db.session.execute(
            sa.select(sa.func.count(Student.id)).where(Student.standard_id == standard_id)
        ).scalar_one()
    )
    return b_count, s_count


def _batch_student_count(batch_id: uuid.UUID) -> int:
    return int(
        db.session.execute(
            sa.select(sa.func.count(Student.id)).where(Student.batch_id == batch_id)
        ).scalar_one()
    )


def get_standard_or_404(standard_id: uuid.UUID) -> Standard:
    standard = db.session.get(Standard, standard_id)
    if standard is None:
        raise NotFoundError("Standard not found.")
    return standard


def get_batch_or_404(batch_id: uuid.UUID) -> Batch:
    batch = db.session.get(Batch, batch_id)
    if batch is None:
        raise NotFoundError("Batch not found.")
    return batch


def list_standards(active_only: bool = False) -> list[dict]:
    batch_counts = (
        sa.select(Batch.standard_id, sa.func.count(Batch.id).label("b_cnt"))
        .group_by(Batch.standard_id)
        .subquery()
    )
    student_counts = (
        sa.select(Student.standard_id, sa.func.count(Student.id).label("s_cnt"))
        .group_by(Student.standard_id)
        .subquery()
    )

    stmt = (
        sa.select(
            Standard,
            sa.func.coalesce(batch_counts.c.b_cnt, 0),
            sa.func.coalesce(student_counts.c.s_cnt, 0),
        )
        .outerjoin(batch_counts, batch_counts.c.standard_id == Standard.id)
        .outerjoin(student_counts, student_counts.c.standard_id == Standard.id)
        .order_by(sa.func.lower(Standard.name).asc())
    )
    if active_only:
        stmt = stmt.where(Standard.is_active.is_(True))

    rows = db.session.execute(stmt).all()
    return [
        serialize_standard(std, batches_count=int(b_cnt), students_count=int(s_cnt))
        for std, b_cnt, s_cnt in rows
    ]


def create_standard(
    name: str,
    is_active: bool = True,
    actor_id: uuid.UUID | None = None,
) -> dict:
    existing = db.session.execute(
        sa.select(Standard).where(sa.func.lower(Standard.name) == name.lower())
    ).scalar_one_or_none()
    if existing is not None:
        raise ConflictError(f"Standard '{name}' already exists.")

    standard = Standard(name=name, is_active=is_active)
    db.session.add(standard)
    try:
        db.session.flush()
        record_change(
            entity_type="standard",
            entity_id=standard.id,
            action="create",
            old_values=None,
            new_values=_standard_snapshot(standard),
            changed_by=actor_id,
        )
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        raise ConflictError(f"Standard '{name}' already exists.")

    return serialize_standard(standard, batches_count=0, students_count=0)


def update_standard(
    standard_id: uuid.UUID,
    *,
    name: str,
    is_active: bool,
    actor_id: uuid.UUID | None = None,
) -> dict:
    standard = get_standard_or_404(standard_id)
    dup = db.session.execute(
        sa.select(Standard.id).where(
            sa.func.lower(Standard.name) == name.lower(),
            Standard.id != standard.id,
        )
    ).scalar_one_or_none()
    if dup is not None:
        raise ConflictError(f"Standard '{name}' already exists.")

    old_vals = _standard_snapshot(standard)
    standard.name = name
    standard.is_active = is_active
    new_vals = _standard_snapshot(standard)

    try:
        if old_vals != new_vals:
            record_change(
                entity_type="standard",
                entity_id=standard.id,
                action="update",
                old_values=old_vals,
                new_values=new_vals,
                changed_by=actor_id,
            )
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        raise ConflictError(f"Standard '{name}' already exists.")

    b_count, s_count = _standard_counts(standard.id)
    return serialize_standard(standard, batches_count=b_count, students_count=s_count)


def set_standard_status(
    standard_id: uuid.UUID,
    is_active: bool,
    actor_id: uuid.UUID | None = None,
) -> dict:
    standard = get_standard_or_404(standard_id)
    old_vals = _standard_snapshot(standard)
    standard.is_active = is_active
    new_vals = _standard_snapshot(standard)

    if old_vals != new_vals:
        record_change(
            entity_type="standard",
            entity_id=standard.id,
            action="activate" if is_active else "deactivate",
            old_values=old_vals,
            new_values=new_vals,
            changed_by=actor_id,
        )
    db.session.commit()

    b_count, s_count = _standard_counts(standard.id)
    return serialize_standard(standard, batches_count=b_count, students_count=s_count)


def delete_standard(
    standard_id: uuid.UUID,
    actor_id: uuid.UUID | None = None,
) -> None:
    standard = get_standard_or_404(standard_id)
    b_count, s_count = _standard_counts(standard.id)
    if b_count > 0 or s_count > 0:
        raise ConflictError(
            "Standard has batches or students and cannot be deleted. Deactivate it instead."
        )

    old_vals = _standard_snapshot(standard)
    record_change(
        entity_type="standard",
        entity_id=standard.id,
        action="delete",
        old_values=old_vals,
        new_values=None,
        changed_by=actor_id,
    )
    db.session.delete(standard)
    db.session.commit()


def undo_standard(
    standard_id: uuid.UUID,
    actor_id: uuid.UUID | None = None,
) -> dict:
    standard = get_standard_or_404(standard_id)
    entry = get_latest_undoable_entry("standard", standard.id)
    prev = entry.old_values or {}

    target_name = str(prev.get("name", standard.name))
    target_active = bool(prev.get("is_active", standard.is_active))

    dup = db.session.execute(
        sa.select(Standard.id).where(
            sa.func.lower(Standard.name) == target_name.lower(),
            Standard.id != standard.id,
        )
    ).scalar_one_or_none()
    if dup is not None:
        raise ConflictError(
            f"Cannot undo: standard name '{target_name}' is already in use."
        )

    current_vals = _standard_snapshot(standard)
    standard.name = target_name
    standard.is_active = target_active
    reverted_vals = _standard_snapshot(standard)

    record_change(
        entity_type="standard",
        entity_id=standard.id,
        action="undo",
        old_values=current_vals,
        new_values=reverted_vals,
        changed_by=actor_id,
    )
    db.session.commit()

    b_count, s_count = _standard_counts(standard.id)
    return serialize_standard(standard, batches_count=b_count, students_count=s_count)


def list_batches(
    standard_id: uuid.UUID | None = None,
    active_only: bool = False,
) -> list[dict]:
    student_counts = (
        sa.select(Student.batch_id, sa.func.count(Student.id).label("s_cnt"))
        .group_by(Student.batch_id)
        .subquery()
    )

    stmt = (
        sa.select(
            Batch,
            Standard.name,
            sa.func.coalesce(student_counts.c.s_cnt, 0),
        )
        .join(Standard, Batch.standard_id == Standard.id)
        .outerjoin(student_counts, student_counts.c.batch_id == Batch.id)
        .order_by(sa.func.lower(Standard.name).asc(), sa.func.lower(Batch.name).asc())
    )
    if standard_id is not None:
        stmt = stmt.where(Batch.standard_id == standard_id)
    if active_only:
        stmt = stmt.where(Batch.is_active.is_(True))

    rows = db.session.execute(stmt).all()
    return [
        serialize_batch(batch, standard_name=std_name, students_count=int(s_cnt))
        for batch, std_name, s_cnt in rows
    ]


def create_batch(
    name: str,
    standard_id: uuid.UUID,
    is_active: bool = True,
    actor_id: uuid.UUID | None = None,
) -> dict:
    standard = db.session.get(Standard, standard_id)
    if standard is None:
        raise NotFoundError("Selected standard was not found.")

    existing = db.session.execute(
        sa.select(Batch).where(
            Batch.standard_id == standard_id,
            sa.func.lower(Batch.name) == name.lower(),
        )
    ).scalar_one_or_none()
    if existing is not None:
        raise ConflictError(
            f"Batch '{name}' already exists under standard '{standard.name}'."
        )

    batch = Batch(name=name, standard_id=standard_id, is_active=is_active)
    db.session.add(batch)
    try:
        db.session.flush()
        record_change(
            entity_type="batch",
            entity_id=batch.id,
            action="create",
            old_values=None,
            new_values=_batch_snapshot(batch),
            changed_by=actor_id,
        )
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        raise ConflictError(
            f"Batch '{name}' already exists under standard '{standard.name}'."
        )

    return serialize_batch(batch, standard_name=standard.name, students_count=0)


def update_batch(
    batch_id: uuid.UUID,
    *,
    name: str,
    standard_id: uuid.UUID,
    is_active: bool,
    actor_id: uuid.UUID | None = None,
) -> dict:
    batch = get_batch_or_404(batch_id)
    target_standard = db.session.get(Standard, standard_id)
    if target_standard is None:
        raise NotFoundError("Selected standard was not found.")

    s_count = _batch_student_count(batch.id)
    if standard_id != batch.standard_id and s_count > 0:
        raise ConflictError(
            "Cannot move a batch that has assigned students to another standard."
        )

    dup = db.session.execute(
        sa.select(Batch.id).where(
            Batch.standard_id == standard_id,
            sa.func.lower(Batch.name) == name.lower(),
            Batch.id != batch.id,
        )
    ).scalar_one_or_none()
    if dup is not None:
        raise ConflictError(
            f"Batch '{name}' already exists under standard '{target_standard.name}'."
        )

    old_vals = _batch_snapshot(batch)
    batch.name = name
    batch.standard_id = standard_id
    batch.is_active = is_active
    new_vals = _batch_snapshot(batch)

    try:
        if old_vals != new_vals:
            record_change(
                entity_type="batch",
                entity_id=batch.id,
                action="update",
                old_values=old_vals,
                new_values=new_vals,
                changed_by=actor_id,
            )
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        raise ConflictError(
            f"Batch '{name}' already exists under standard '{target_standard.name}'."
        )

    return serialize_batch(
        batch, standard_name=target_standard.name, students_count=s_count
    )


def set_batch_status(
    batch_id: uuid.UUID,
    is_active: bool,
    actor_id: uuid.UUID | None = None,
) -> dict:
    batch = get_batch_or_404(batch_id)
    standard = get_standard_or_404(batch.standard_id)
    old_vals = _batch_snapshot(batch)
    batch.is_active = is_active
    new_vals = _batch_snapshot(batch)

    if old_vals != new_vals:
        record_change(
            entity_type="batch",
            entity_id=batch.id,
            action="activate" if is_active else "deactivate",
            old_values=old_vals,
            new_values=new_vals,
            changed_by=actor_id,
        )
    db.session.commit()

    return serialize_batch(
        batch,
        standard_name=standard.name,
        students_count=_batch_student_count(batch.id),
    )


def delete_batch(
    batch_id: uuid.UUID,
    actor_id: uuid.UUID | None = None,
) -> None:
    batch = get_batch_or_404(batch_id)
    s_count = _batch_student_count(batch.id)
    if s_count > 0:
        raise ConflictError(
            "Batch has assigned students and cannot be deleted. Deactivate it instead."
        )

    old_vals = _batch_snapshot(batch)
    record_change(
        entity_type="batch",
        entity_id=batch.id,
        action="delete",
        old_values=old_vals,
        new_values=None,
        changed_by=actor_id,
    )
    db.session.delete(batch)
    db.session.commit()


def undo_batch(
    batch_id: uuid.UUID,
    actor_id: uuid.UUID | None = None,
) -> dict:
    batch = get_batch_or_404(batch_id)
    entry = get_latest_undoable_entry("batch", batch.id)
    prev = entry.old_values or {}

    target_name = str(prev.get("name", batch.name))
    target_standard_id = uuid.UUID(str(prev.get("standard_id", batch.standard_id)))
    target_active = bool(prev.get("is_active", batch.is_active))

    target_standard = db.session.get(Standard, target_standard_id)
    if target_standard is None:
        raise ConflictError("Cannot undo: previous standard no longer exists.")

    s_count = _batch_student_count(batch.id)
    if target_standard_id != batch.standard_id and s_count > 0:
        raise ConflictError(
            "Cannot undo: batch currently has students and cannot move standards."
        )

    dup = db.session.execute(
        sa.select(Batch.id).where(
            Batch.standard_id == target_standard_id,
            sa.func.lower(Batch.name) == target_name.lower(),
            Batch.id != batch.id,
        )
    ).scalar_one_or_none()
    if dup is not None:
        raise ConflictError(
            f"Cannot undo: batch '{target_name}' already exists under '{target_standard.name}'."
        )

    current_vals = _batch_snapshot(batch)
    batch.name = target_name
    batch.standard_id = target_standard_id
    batch.is_active = target_active
    reverted_vals = _batch_snapshot(batch)

    record_change(
        entity_type="batch",
        entity_id=batch.id,
        action="undo",
        old_values=current_vals,
        new_values=reverted_vals,
        changed_by=actor_id,
    )
    db.session.commit()

    return serialize_batch(
        batch, standard_name=target_standard.name, students_count=s_count
    )
