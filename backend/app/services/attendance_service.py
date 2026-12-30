import calendar
import csv
from datetime import date, datetime, timedelta, timezone
import io
import re
import uuid

import sqlalchemy as sa
from sqlalchemy.exc import IntegrityError

from app.extensions import db
from app.models import (
    AdminProfile,
    AttendanceRecord,
    Batch,
    ClassSession,
    Staff,
    Standard,
    Student,
    User,
)
from app.services.history_service import record_change
from app.services.notification_service import sync_student_attendance_notifications
from app.utils.errors import AppError, ConflictError, NotFoundError, ValidationError
from app.utils.pagination import paginate_select


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _summarize_counts(records_map: dict[str, str]) -> dict[str, int]:
    present = sum(1 for st in records_map.values() if st == "present")
    absent = sum(1 for st in records_map.values() if st == "absent")
    late = sum(1 for st in records_map.values() if st == "late")
    return {
        "total": len(records_map),
        "present": present,
        "absent": absent,
        "late": late,
    }


def list_staff_batches(
    *,
    standard_id: uuid.UUID | None = None,
    active_only: bool = True,
    session_date: date | None = None,
) -> list[dict]:
    """List batches with student counts and optional marked session count for a date."""
    if standard_id is not None and db.session.get(Standard, standard_id) is None:
        raise NotFoundError("Standard not found.")

    student_counts = (
        sa.select(Student.batch_id, sa.func.count(Student.id).label("s_cnt"))
        .join(Student.user)
        .where(User.is_active.is_(True))
        .group_by(Student.batch_id)
        .subquery()
    )

    session_stmt = sa.select(
        ClassSession.batch_id, sa.func.count(ClassSession.id).label("sess_cnt")
    )
    if session_date is not None:
        session_stmt = session_stmt.where(ClassSession.session_date == session_date)
    session_counts = session_stmt.group_by(ClassSession.batch_id).subquery()

    stmt = (
        sa.select(
            Batch.id,
            Batch.name,
            Batch.standard_id,
            Standard.name.label("standard_name"),
            Batch.is_active,
            sa.func.coalesce(student_counts.c.s_cnt, 0).label("students_count"),
            sa.func.coalesce(session_counts.c.sess_cnt, 0).label("marked_sessions_count"),
        )
        .join(Standard, Batch.standard_id == Standard.id)
        .outerjoin(student_counts, student_counts.c.batch_id == Batch.id)
        .outerjoin(session_counts, session_counts.c.batch_id == Batch.id)
    )

    if session_date is not None:
        # Pending batches (0 sessions on session_date) come first
        stmt = stmt.order_by(
            sa.case(
                (sa.func.coalesce(session_counts.c.sess_cnt, 0) == 0, 0),
                else_=1,
            ).asc(),
            sa.func.lower(Standard.name).asc(),
            sa.func.lower(Batch.name).asc(),
        )
    else:
        stmt = stmt.order_by(
            sa.func.lower(Standard.name).asc(),
            sa.func.lower(Batch.name).asc(),
        )

    if standard_id is not None:
        stmt = stmt.where(Batch.standard_id == standard_id)
    if active_only:
        stmt = stmt.where(Batch.is_active.is_(True), Standard.is_active.is_(True))

    rows = db.session.execute(stmt).all()
    return [
        {
            "id": str(r.id),
            "name": r.name,
            "standard_id": str(r.standard_id),
            "standard_name": r.standard_name,
            "is_active": r.is_active,
            "students_count": int(r.students_count),
            "marked_sessions_count": int(r.marked_sessions_count),
        }
        for r in rows
    ]


def get_batch_roster(
    batch_id: uuid.UUID,
    *,
    active_only: bool = True,
    page: int = 1,
    per_page: int = 100,
) -> dict:
    batch_row = db.session.execute(
        sa.select(Batch.id, Batch.name, Batch.standard_id, Standard.name, Batch.is_active)
        .join(Standard, Batch.standard_id == Standard.id)
        .where(Batch.id == batch_id)
    ).one_or_none()
    if batch_row is None:
        raise NotFoundError("Batch not found.")

    stmt = (
        sa.select(
            Student.id,
            Student.student_code,
            Student.full_name,
            User.is_active,
        )
        .join(Student.user)
        .where(Student.batch_id == batch_id)
        .order_by(Student.student_code.asc(), sa.func.lower(Student.full_name).asc())
    )
    if active_only:
        stmt = stmt.where(User.is_active.is_(True))

    rows, pagination = paginate_select(stmt, page=page, per_page=per_page)
    return {
        "batch": {
            "id": str(batch_row[0]),
            "name": batch_row[1],
            "standard_id": str(batch_row[2]),
            "standard_name": batch_row[3],
            "is_active": batch_row[4],
        },
        "students": [
            {
                "id": str(r.id),
                "student_code": r.student_code,
                "full_name": r.full_name,
                "is_active": r.is_active,
            }
            for r in rows
        ],
        "pagination": pagination,
    }


def get_marking_sheet(
    *,
    standard_id: uuid.UUID,
    batch_id: uuid.UUID | None,
    session_date: date,
    label: str,
) -> dict:
    """Return batch rosters and any already-marked session records in 3 indexed queries."""
    standard = db.session.get(Standard, standard_id)
    if standard is None:
        raise NotFoundError("Standard not found.")

    batch_stmt = (
        sa.select(Batch.id, Batch.name, Batch.standard_id, Batch.is_active)
        .where(Batch.standard_id == standard_id, Batch.is_active.is_(True))
        .order_by(sa.func.lower(Batch.name).asc())
    )
    if batch_id is not None:
        batch_stmt = batch_stmt.where(Batch.id == batch_id)

    batch_rows = db.session.execute(batch_stmt).all()
    if batch_id is not None and not batch_rows:
        raise NotFoundError("Batch not found under the selected standard.")

    batch_ids = [b.id for b in batch_rows]
    if not batch_ids:
        return {
            "standard": {"id": str(standard.id), "name": standard.name},
            "date": session_date.isoformat(),
            "label": label,
            "batches": [],
        }

    # Query 2: active students across target batches
    student_rows = db.session.execute(
        sa.select(
            Student.id,
            Student.batch_id,
            Student.student_code,
            Student.full_name,
        )
        .join(Student.user)
        .where(Student.batch_id.in_(batch_ids), User.is_active.is_(True))
        .order_by(Student.student_code.asc(), sa.func.lower(Student.full_name).asc())
    ).all()

    # Query 3: any existing ClassSession + AttendanceRecords for (batch_ids, session_date, lower(label))
    existing_sessions = (
        db.session.execute(
            sa.select(ClassSession).where(
                ClassSession.batch_id.in_(batch_ids),
                ClassSession.session_date == session_date,
                sa.func.lower(ClassSession.label) == label.lower(),
            )
        )
        .scalars()
        .all()
    )
    session_by_batch = {s.batch_id: s for s in existing_sessions}

    records_by_session: dict[uuid.UUID, dict[uuid.UUID, str]] = {}
    marker_user_by_session: dict[uuid.UUID, uuid.UUID] = {}
    marker_names: dict[uuid.UUID, str] = {}
    if existing_sessions:
        sess_ids = [s.id for s in existing_sessions]
        rec_rows = db.session.execute(
            sa.select(
                AttendanceRecord.session_id,
                AttendanceRecord.student_id,
                AttendanceRecord.status,
                AttendanceRecord.marked_by,
                AttendanceRecord.marked_at,
            )
            .where(AttendanceRecord.session_id.in_(sess_ids))
            .order_by(AttendanceRecord.marked_at.desc())
        ).all()
        for r in rec_rows:
            records_by_session.setdefault(r.session_id, {})[r.student_id] = r.status
            if r.session_id not in marker_user_by_session and r.marked_by is not None:
                marker_user_by_session[r.session_id] = r.marked_by
        for s in existing_sessions:
            if s.id not in marker_user_by_session and s.created_by is not None:
                marker_user_by_session[s.id] = s.created_by

        actor_ids = list(set(marker_user_by_session.values()))
        if actor_ids:
            actor_rows = db.session.execute(
                sa.select(
                    User.id,
                    User.login_id,
                    Staff.full_name.label("staff_name"),
                    AdminProfile.full_name.label("admin_name"),
                )
                .outerjoin(Staff, Staff.user_id == User.id)
                .outerjoin(AdminProfile, AdminProfile.user_id == User.id)
                .where(User.id.in_(actor_ids))
            ).all()
            for ar in actor_rows:
                marker_names[ar.id] = ar.staff_name or ar.admin_name or ar.login_id

    students_by_batch: dict[uuid.UUID, list] = {}
    for st in student_rows:
        students_by_batch.setdefault(st.batch_id, []).append(st)

    batches_payload = []
    for b in batch_rows:
        sess = session_by_batch.get(b.id)
        status_map = records_by_session.get(sess.id, {}) if sess else {}
        b_students = students_by_batch.get(b.id, [])
        marker_id = marker_user_by_session.get(sess.id) if sess else None
        batches_payload.append(
            {
                "id": str(b.id),
                "name": b.name,
                "standard_id": str(b.standard_id),
                "existing_session": (
                    {
                        "id": str(sess.id),
                        "label": sess.label,
                        "session_date": sess.session_date.isoformat(),
                        "updated_at": sess.updated_at.isoformat() if sess.updated_at else None,
                        "marked_by_name": marker_names.get(marker_id) if marker_id else None,
                    }
                    if sess
                    else None
                ),
                "students": [
                    {
                        "id": str(st.id),
                        "student_code": st.student_code,
                        "full_name": st.full_name,
                        "status": status_map.get(st.id, "present"),
                    }
                    for st in b_students
                ],
            }
        )

    return {
        "standard": {"id": str(standard.id), "name": standard.name},
        "date": session_date.isoformat(),
        "label": label,
        "batches": batches_payload,
    }


def list_class_sessions(
    *,
    batch_id: uuid.UUID | None = None,
    standard_id: uuid.UUID | None = None,
    session_date: date | None = None,
    from_date: date | None = None,
    to_date: date | None = None,
    page: int = 1,
    per_page: int = 20,
) -> tuple[list[dict], dict]:
    stmt = (
        sa.select(
            ClassSession.id,
            ClassSession.batch_id,
            Batch.name.label("batch_name"),
            Batch.standard_id,
            Standard.name.label("standard_name"),
            ClassSession.session_date,
            ClassSession.label,
            ClassSession.created_at,
            ClassSession.updated_at,
        )
        .join(Batch, ClassSession.batch_id == Batch.id)
        .join(Standard, Batch.standard_id == Standard.id)
        .order_by(ClassSession.session_date.desc(), ClassSession.updated_at.desc())
    )

    if batch_id is not None:
        stmt = stmt.where(ClassSession.batch_id == batch_id)
    if standard_id is not None:
        stmt = stmt.where(Batch.standard_id == standard_id)
    if session_date is not None:
        stmt = stmt.where(ClassSession.session_date == session_date)
    if from_date is not None:
        stmt = stmt.where(ClassSession.session_date >= from_date)
    if to_date is not None:
        stmt = stmt.where(ClassSession.session_date <= to_date)

    rows, pagination = paginate_select(stmt, page=page, per_page=per_page)

    counts_by_session: dict[uuid.UUID, dict[str, int]] = {}
    if rows:
        page_session_ids = [r.id for r in rows]
        count_rows = db.session.execute(
            sa.select(
                AttendanceRecord.session_id,
                sa.func.count(AttendanceRecord.id).label("total_count"),
                sa.func.sum(
                    sa.case((AttendanceRecord.status == "present", 1), else_=0)
                ).label("present_count"),
                sa.func.sum(
                    sa.case((AttendanceRecord.status == "absent", 1), else_=0)
                ).label("absent_count"),
                sa.func.sum(
                    sa.case((AttendanceRecord.status == "late", 1), else_=0)
                ).label("late_count"),
            )
            .where(AttendanceRecord.session_id.in_(page_session_ids))
            .group_by(AttendanceRecord.session_id)
        ).all()
        for cr in count_rows:
            counts_by_session[cr.session_id] = {
                "total": int(cr.total_count),
                "present": int(cr.present_count),
                "absent": int(cr.absent_count),
                "late": int(cr.late_count),
            }

    sessions = [
        {
            "id": str(r.id),
            "batch_id": str(r.batch_id),
            "batch_name": r.batch_name,
            "standard_id": str(r.standard_id),
            "standard_name": r.standard_name,
            "session_date": r.session_date.isoformat(),
            "label": r.label,
            "counts": counts_by_session.get(
                r.id, {"total": 0, "present": 0, "absent": 0, "late": 0}
            ),
            "created_at": r.created_at.isoformat() if r.created_at else None,
            "updated_at": r.updated_at.isoformat() if r.updated_at else None,
        }
        for r in rows
    ]
    return sessions, pagination


def get_class_session_detail(session_id: uuid.UUID) -> dict:
    session_row = db.session.execute(
        sa.select(
            ClassSession,
            Batch.name.label("batch_name"),
            Batch.standard_id,
            Standard.name.label("standard_name"),
        )
        .join(Batch, ClassSession.batch_id == Batch.id)
        .join(Standard, Batch.standard_id == Standard.id)
        .where(ClassSession.id == session_id)
    ).one_or_none()
    if session_row is None:
        raise NotFoundError("Attendance session not found.")

    session_obj, batch_name, standard_id, standard_name = session_row

    record_rows = db.session.execute(
        sa.select(
            AttendanceRecord.id,
            AttendanceRecord.student_id,
            AttendanceRecord.status,
            AttendanceRecord.marked_at,
            Student.student_code,
            Student.full_name,
        )
        .join(Student, AttendanceRecord.student_id == Student.id)
        .where(AttendanceRecord.session_id == session_obj.id)
        .order_by(Student.student_code.asc(), sa.func.lower(Student.full_name).asc())
    ).all()

    records = [
        {
            "id": str(r.id),
            "student_id": str(r.student_id),
            "student_code": r.student_code,
            "full_name": r.full_name,
            "status": r.status,
            "marked_at": r.marked_at.isoformat() if r.marked_at else None,
        }
        for r in record_rows
    ]
    counts = _summarize_counts({r["student_id"]: r["status"] for r in records})

    return {
        "session": {
            "id": str(session_obj.id),
            "batch_id": str(session_obj.batch_id),
            "batch_name": batch_name,
            "standard_id": str(standard_id),
            "standard_name": standard_name,
            "session_date": session_obj.session_date.isoformat(),
            "label": session_obj.label,
            "counts": counts,
            "created_at": session_obj.created_at.isoformat() if session_obj.created_at else None,
            "updated_at": session_obj.updated_at.isoformat() if session_obj.updated_at else None,
        },
        "records": records,
    }


def _normalize_dt_naive_utc(dt: datetime) -> datetime:
    if dt.tzinfo is not None:
        return dt.astimezone(timezone.utc).replace(tzinfo=None)
    return dt


def save_class_session_attendance(
    *,
    batch_id: uuid.UUID | None,
    session_date: date,
    label: str,
    records: list[dict],
    actor_id: uuid.UUID,
    existing_session_id: uuid.UUID | None = None,
    expected_updated_at: datetime | None = None,
    expect_new: bool = False,
    force_overwrite: bool = False,
) -> tuple[dict, bool]:
    """Create or update a ClassSession and all its AttendanceRecords in one transaction."""
    if existing_session_id is not None:
        session_obj = db.session.get(ClassSession, existing_session_id)
        if session_obj is None:
            raise NotFoundError("Attendance session not found.")
        if batch_id is not None and batch_id != session_obj.batch_id:
            raise ValidationError(
                "Cannot move an attendance session to another batch.",
                details={"batch_id": "batch_id does not match this session."},
            )
        resolved_batch_id = session_obj.batch_id
        batch_row = db.session.get(Batch, resolved_batch_id)
        resolved_batch_name = batch_row.name if batch_row else "Batch"
    else:
        assert batch_id is not None
        resolved_batch_id = batch_id
        batch = db.session.get(Batch, resolved_batch_id)
        if batch is None:
            raise NotFoundError("Batch not found.")
        resolved_batch_name = batch.name
        session_obj = db.session.execute(
            sa.select(ClassSession).where(
                ClassSession.batch_id == resolved_batch_id,
                ClassSession.session_date == session_date,
                sa.func.lower(ClassSession.label) == label.lower(),
            )
        ).scalar_one_or_none()

    # Optimistic concurrency warning if someone else saved after sheet was opened
    if not force_overwrite and session_obj is not None:
        if expect_new:
            raise ConflictError(
                "Someone else already saved attendance for this batch and session after you opened it. Confirm to overwrite their saved marks.",
                code="SESSION_MODIFIED_CONFLICT",
            )
        if expected_updated_at is not None and session_obj.updated_at is not None:
            current_utc = _normalize_dt_naive_utc(session_obj.updated_at)
            expected_utc = _normalize_dt_naive_utc(expected_updated_at)
            if abs((current_utc - expected_utc).total_seconds()) > 0.001:
                raise ConflictError(
                    "Someone else updated this attendance session after you opened it. Confirm to overwrite their saved marks.",
                    code="SESSION_MODIFIED_CONFLICT",
                )

    # Verify all students belong to resolved_batch_id in one query.
    student_ids = [item["student_id"] for item in records]
    valid_ids = set(
        db.session.execute(
            sa.select(Student.id).where(
                Student.batch_id == resolved_batch_id,
                Student.id.in_(student_ids),
            )
        )
        .scalars()
        .all()
    )
    if len(valid_ids) != len(student_ids):
        raise ValidationError(
            "All students in attendance records must belong to the selected batch.",
            details={"records": "One or more students do not belong to this batch."},
        )

    now = _utcnow()
    incoming_map = {str(item["student_id"]): item["status"] for item in records}

    if session_obj is None:
        new_session_id = uuid.uuid4()
        session_obj = ClassSession(
            id=new_session_id,
            batch_id=resolved_batch_id,
            session_date=session_date,
            label=label,
            created_by=actor_id,
        )
        db.session.add(session_obj)
        db.session.flush()

        new_records = [
            AttendanceRecord(
                session_id=session_obj.id,
                student_id=item["student_id"],
                status=item["status"],
                marked_by=actor_id,
                marked_at=now,
            )
            for item in records
        ]
        db.session.add_all(new_records)

        record_change(
            entity_type="class_session",
            entity_id=session_obj.id,
            action="create",
            old_values=None,
            new_values={
                "batch_id": str(resolved_batch_id),
                "session_date": session_date.isoformat(),
                "label": label,
                "counts": _summarize_counts(incoming_map),
                "records": incoming_map,
            },
            changed_by=actor_id,
        )
        sync_student_attendance_notifications(
            session_obj=session_obj,
            batch_name=resolved_batch_name,
            records=records,
        )
        try:
            db.session.commit()
        except IntegrityError:
            db.session.rollback()
            raise ConflictError(
                "An attendance session with this batch, date, and label already exists."
            )

        return get_class_session_detail(session_obj.id), True

    # Check label/date collision if updating existing session by ID
    if existing_session_id is not None and (
        session_obj.session_date != session_date
        or session_obj.label.lower() != label.lower()
    ):
        dup = db.session.execute(
            sa.select(ClassSession.id).where(
                ClassSession.batch_id == resolved_batch_id,
                ClassSession.session_date == session_date,
                sa.func.lower(ClassSession.label) == label.lower(),
                ClassSession.id != session_obj.id,
            )
        ).scalar_one_or_none()
        if dup is not None:
            raise ConflictError(
                "Another session already exists for this batch, date, and label."
            )

    existing_rows = (
        db.session.execute(
            sa.select(AttendanceRecord).where(
                AttendanceRecord.session_id == session_obj.id
            )
        )
        .scalars()
        .all()
    )
    existing_by_student = {row.student_id: row for row in existing_rows}
    old_records_map = {str(row.student_id): row.status for row in existing_rows}

    old_snapshot = {
        "batch_id": str(resolved_batch_id),
        "session_date": session_obj.session_date.isoformat(),
        "label": session_obj.label,
        "counts": _summarize_counts(old_records_map),
        "records": old_records_map,
    }

    session_obj.session_date = session_date
    session_obj.label = label
    session_obj.updated_at = now

    to_insert: list[AttendanceRecord] = []
    for item in records:
        sid = item["student_id"]
        status = item["status"]
        existing_rec = existing_by_student.get(sid)
        if existing_rec is not None:
            if existing_rec.status != status:
                existing_rec.status = status
            existing_rec.marked_by = actor_id
            existing_rec.marked_at = now
        else:
            to_insert.append(
                AttendanceRecord(
                    session_id=session_obj.id,
                    student_id=sid,
                    status=status,
                    marked_by=actor_id,
                    marked_at=now,
                )
            )

    if to_insert:
        db.session.add_all(to_insert)

    merged_map = {**old_records_map, **incoming_map}
    new_snapshot = {
        "batch_id": str(resolved_batch_id),
        "session_date": session_date.isoformat(),
        "label": label,
        "counts": _summarize_counts(merged_map),
        "records": merged_map,
    }

    if old_snapshot != new_snapshot:
        record_change(
            entity_type="class_session",
            entity_id=session_obj.id,
            action="update",
            old_values=old_snapshot,
            new_values=new_snapshot,
            changed_by=actor_id,
        )

    sync_student_attendance_notifications(
        session_obj=session_obj,
        batch_name=resolved_batch_name,
        records=records,
    )

    try:
        db.session.commit()
    except IntegrityError:
        db.session.rollback()
        raise ConflictError(
            "Another session already exists for this batch, date, and label."
        )

    return get_class_session_detail(session_obj.id), False


def get_student_attendance(
    *,
    user_id: uuid.UUID,
    period: str,
    start_date: date,
    end_date: date,
) -> dict:
    """Return attendance strictly for the Student linked to the authenticated user_id."""
    student = db.session.execute(
        sa.select(Student).where(Student.user_id == user_id)
    ).scalar_one_or_none()
    if student is None:
        raise NotFoundError("Student profile not found.")

    rows = db.session.execute(
        sa.select(
            AttendanceRecord.id,
            AttendanceRecord.status,
            AttendanceRecord.marked_at,
            ClassSession.id.label("session_id"),
            ClassSession.session_date,
            ClassSession.label,
            Batch.name.label("batch_name"),
            Standard.name.label("standard_name"),
        )
        .join(ClassSession, AttendanceRecord.session_id == ClassSession.id)
        .join(Batch, ClassSession.batch_id == Batch.id)
        .join(Standard, Batch.standard_id == Standard.id)
        .where(
            AttendanceRecord.student_id == student.id,
            ClassSession.session_date >= start_date,
            ClassSession.session_date <= end_date,
        )
        .order_by(ClassSession.session_date.asc(), sa.func.lower(ClassSession.label).asc())
    ).all()

    records = [
        {
            "id": str(r.id),
            "session_id": str(r.session_id),
            "session_date": r.session_date.isoformat(),
            "label": r.label,
            "batch_name": r.batch_name,
            "standard_name": r.standard_name,
            "status": r.status,
            "marked_at": r.marked_at.isoformat() if r.marked_at else None,
        }
        for r in rows
    ]

    present = sum(1 for r in records if r["status"] == "present")
    absent = sum(1 for r in records if r["status"] == "absent")
    late = sum(1 for r in records if r["status"] == "late")
    total_sessions = len(records)
    attended = present + late
    attendance_percentage = (
        round((attended / total_sessions) * 100, 1) if total_sessions > 0 else 0.0
    )

    return {
        "period": period,
        "start_date": start_date.isoformat(),
        "end_date": end_date.isoformat(),
        "summary": {
            "total_sessions": total_sessions,
            "present": present,
            "absent": absent,
            "late": late,
            "attended": attended,
            "attendance_percentage": attendance_percentage,
        },
        "records": records,
    }


def resolve_register_date_range(
    *,
    period: str | None = None,
    ref_date: date | None = None,
    from_date: date | None = None,
    to_date: date | None = None,
) -> tuple[str, date, date]:
    if from_date is not None or to_date is not None:
        if from_date is None or to_date is None:
            raise ValidationError(
                "Both from_date and to_date are required for a custom range."
            )
        if from_date > to_date:
            raise ValidationError("Start date cannot be after end date.")
        if (to_date - from_date).days > 366:
            raise ValidationError("Date range cannot exceed 366 days.")
        return "custom", from_date, to_date

    resolved_period = (period or "month").strip().lower()
    if resolved_period not in {"week", "month"}:
        raise ValidationError(
            "Invalid period.",
            details={"period": "period must be 'week' or 'month'."},
        )

    anchor = ref_date or date.today()
    if resolved_period == "week":
        start = anchor - timedelta(days=anchor.weekday())
        end = start + timedelta(days=6)
    else:
        last_day = calendar.monthrange(anchor.year, anchor.month)[1]
        start = anchor.replace(day=1)
        end = anchor.replace(day=last_day)
    return resolved_period, start, end


def get_batch_attendance_register(
    *,
    batch_id: uuid.UUID,
    standard_id: uuid.UUID | None = None,
    period: str | None = None,
    ref_date: date | None = None,
    from_date: date | None = None,
    to_date: date | None = None,
) -> dict:
    """Return batch register matrix (students as rows, sessions in range as columns)."""
    resolved_period, start_date, end_date = resolve_register_date_range(
        period=period,
        ref_date=ref_date,
        from_date=from_date,
        to_date=to_date,
    )

    batch_row = db.session.execute(
        sa.select(
            Batch.id,
            Batch.name,
            Batch.standard_id,
            Standard.name.label("standard_name"),
        )
        .join(Standard, Batch.standard_id == Standard.id)
        .where(Batch.id == batch_id)
    ).one_or_none()
    if batch_row is None:
        raise NotFoundError("Batch not found.")
    if standard_id is not None and batch_row.standard_id != standard_id:
        raise NotFoundError("Batch not found under the selected standard.")

    session_rows = db.session.execute(
        sa.select(
            ClassSession.id,
            ClassSession.session_date,
            ClassSession.label,
            ClassSession.updated_at,
        )
        .where(
            ClassSession.batch_id == batch_id,
            ClassSession.session_date >= start_date,
            ClassSession.session_date <= end_date,
        )
        .order_by(ClassSession.session_date.asc(), sa.func.lower(ClassSession.label).asc())
    ).all()

    session_ids = [s.id for s in session_rows]

    records_by_student: dict[uuid.UUID, dict[str, str]] = {}
    recorded_student_ids: set[uuid.UUID] = set()
    if session_ids:
        rec_rows = db.session.execute(
            sa.select(
                AttendanceRecord.student_id,
                AttendanceRecord.session_id,
                AttendanceRecord.status,
            ).where(AttendanceRecord.session_id.in_(session_ids))
        ).all()
        for r in rec_rows:
            recorded_student_ids.add(r.student_id)
            records_by_student.setdefault(r.student_id, {})[str(r.session_id)] = r.status

    student_filter = sa.or_(User.is_active.is_(True), Student.id.in_(recorded_student_ids)) if recorded_student_ids else User.is_active.is_(True)
    student_rows = db.session.execute(
        sa.select(
            Student.id,
            Student.student_code,
            Student.full_name,
            User.is_active,
        )
        .join(Student.user)
        .where(Student.batch_id == batch_id, student_filter)
        .order_by(Student.student_code.asc(), sa.func.lower(Student.full_name).asc())
    ).all()

    rows_payload = []
    for st in student_rows:
        marks_map = records_by_student.get(st.id, {})
        present = sum(1 for v in marks_map.values() if v == "present")
        absent = sum(1 for v in marks_map.values() if v == "absent")
        late = sum(1 for v in marks_map.values() if v == "late")
        marked_total = present + absent + late
        attended = present + late
        percentage = round((attended / marked_total) * 100, 1) if marked_total > 0 else 0.0
        rows_payload.append(
            {
                "student_id": str(st.id),
                "student_code": st.student_code,
                "full_name": st.full_name,
                "is_active": st.is_active,
                "marks": marks_map,
                "present": present,
                "absent": absent,
                "late": late,
                "attended": attended,
                "total_marked": marked_total,
                "percentage": percentage,
            }
        )

    return {
        "standard": {
            "id": str(batch_row.standard_id),
            "name": batch_row.standard_name,
        },
        "batch": {
            "id": str(batch_row.id),
            "name": batch_row.name,
        },
        "period": resolved_period,
        "start_date": start_date.isoformat(),
        "end_date": end_date.isoformat(),
        "sessions": [
            {
                "id": str(s.id),
                "session_date": s.session_date.isoformat(),
                "label": s.label,
                "updated_at": s.updated_at.isoformat() if s.updated_at else None,
            }
            for s in session_rows
        ],
        "rows": rows_payload,
    }


def _csv_safe_cell(value: str | int | float) -> str:
    text = str(value)
    if text and text[0] in ("=", "+", "-", "@"):
        return f"'{text}"
    if text.lstrip() and text.lstrip()[0] in ("=", "+", "-", "@"):
        return f"'{text}"
    return text


def _slug_part(value: str, *, lowercase: bool = True) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9]+", "-", value.strip()).strip("-")
    if not cleaned:
        cleaned = "batch"
    return cleaned.lower() if lowercase else cleaned


def build_batch_register_csv(
    *,
    batch_id: uuid.UUID,
    standard_id: uuid.UUID | None = None,
    year: int | None = None,
    month: int | None = None,
    ref_date: date | None = None,
) -> tuple[bytes, str]:
    """Generate UTF-8 BOM monthly CSV for a single batch with formula neutralisation."""
    if year is not None or month is not None:
        if year is None or month is None:
            raise ValidationError("Both year and month are required.")
        if year < 2000 or year > 2100 or month < 1 or month > 12:
            raise ValidationError("Invalid month or year.")
        target_ref = date(year, month, 1)
    else:
        target_ref = ref_date or date.today()

    register = get_batch_attendance_register(
        batch_id=batch_id,
        period="month",
        ref_date=target_ref,
    )
    if standard_id is not None and register["standard"]["id"] != str(standard_id):
        raise ValidationError("Selected batch does not belong to the selected standard.")

    sessions = register["sessions"]
    if not sessions:
        raise AppError(
            "No attendance for this month",
            status_code=404,
            code="NO_ATTENDANCE",
        )

    rows = register["rows"]

    session_headers: list[str] = []
    for s in sessions:
        d_str = date.fromisoformat(s["session_date"]).strftime("%d-%m-%Y")
        session_headers.append(f"{d_str} {s['label']}")

    status_letter = {"present": "P", "absent": "A", "late": "L"}
    buf = io.StringIO(newline="")
    writer = csv.writer(buf)

    headers = ["Student Name", *session_headers]
    writer.writerow([_csv_safe_cell(h) for h in headers])

    for r in rows:
        session_cells = [
            status_letter.get(r["marks"].get(s["id"], ""), "") for s in sessions
        ]
        csv_row = [
            _csv_safe_cell(r["full_name"]),
            *[_csv_safe_cell(c) for c in session_cells],
        ]
        writer.writerow(csv_row)

    std_slug = _slug_part(register["standard"]["name"], lowercase=True)
    batch_slug = _slug_part(register["batch"]["name"], lowercase=False)
    month_tag = register["start_date"][:7]
    filename = f"attendance_{std_slug}_{batch_slug}_{month_tag}.csv"

    return buf.getvalue().encode("utf-8-sig"), filename
