from datetime import date, datetime, timezone
import uuid

import sqlalchemy as sa

from app.extensions import db
from app.models import (
    Batch,
    ClassSession,
    Notification,
    Standard,
    Student,
    User,
)
from app.utils.errors import NotFoundError


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def serialize_notification(n: Notification) -> dict:
    return {
        "id": str(n.id),
        "title": n.title,
        "message": n.message,
        "created_at": n.created_at.isoformat() if n.created_at else None,
        "read_at": n.read_at.isoformat() if n.read_at else None,
    }


def notify_admins_account_created(
    *,
    created_user_id: uuid.UUID,
    role: str,
    full_name: str,
    code: str,
    login_id: str,
) -> None:
    """Queue one in-app notification per active Admin when a Student or Staff account is created."""
    admin_ids = (
        db.session.execute(
            sa.select(User.id).where(
                User.role == "admin",
                User.is_active.is_(True),
            )
        )
        .scalars()
        .all()
    )
    if not admin_ids:
        return

    role_label = "Student" if role == "student" else "Staff"
    title = f"New {role_label} Account Created"
    message = f"{full_name} ({code}, Login ID: {login_id}) was created."

    db.session.add_all(
        [
            Notification(
                user_id=admin_id,
                title=title,
                message=message,
                dedup_key=f"acct_created:{created_user_id}:{admin_id}",
            )
            for admin_id in admin_ids
        ]
    )


def sync_student_attendance_notifications(
    *,
    session_obj: ClassSession,
    batch_name: str,
    records: list[dict],
) -> None:
    """Create or update student notifications for absent/late marks without duplicates."""
    student_ids = [r["student_id"] for r in records]
    if not student_ids:
        return

    student_user_rows = db.session.execute(
        sa.select(Student.id, Student.user_id).where(Student.id.in_(student_ids))
    ).all()
    user_by_student = {row.id: row.user_id for row in student_user_rows}

    prefix = f"att:{session_obj.id}:"
    existing_notifications = (
        db.session.execute(
            sa.select(Notification).where(
                Notification.dedup_key.like(f"{prefix}%")
            )
        )
        .scalars()
        .all()
    )
    existing_by_key = {n.dedup_key: n for n in existing_notifications if n.dedup_key}

    for rec in records:
        uid = user_by_student.get(rec["student_id"])
        if uid is None:
            continue
        key = f"{prefix}{uid}"
        status = rec["status"]
        existing = existing_by_key.get(key)

        if status in ("absent", "late"):
            title = "Marked Absent" if status == "absent" else "Marked Late"
            message = (
                f"You were marked {status} for {batch_name} "
                f"({session_obj.label}) on {session_obj.session_date.isoformat()}."
            )
            if existing is not None:
                if existing.title != title or existing.message != message:
                    existing.title = title
                    existing.message = message
            else:
                db.session.add(
                    Notification(
                        user_id=uid,
                        title=title,
                        message=message,
                        dedup_key=key,
                    )
                )
        elif existing is not None:
            # Corrected to present: remove stale absent/late notice.
            db.session.delete(existing)


def sync_staff_unmarked_notifications(
    user: User,
    target_date: date | None = None,
) -> None:
    """Ensure active staff have at most one notification per unmarked active batch today."""
    if user.role != "staff" or not user.is_active:
        return

    today = target_date or date.today()
    today_prefix = f"unmarked:{today.isoformat()}:"

    # Active batches that have >= 1 active student
    active_batches = db.session.execute(
        sa.select(
            Batch.id,
            Batch.name.label("batch_name"),
            Standard.name.label("standard_name"),
        )
        .join(Standard, Batch.standard_id == Standard.id)
        .join(Student, Student.batch_id == Batch.id)
        .join(User, Student.user_id == User.id)
        .where(
            Batch.is_active.is_(True),
            Standard.is_active.is_(True),
            User.is_active.is_(True),
        )
        .group_by(Batch.id, Batch.name, Standard.name)
    ).all()

    marked_batch_ids = set(
        db.session.execute(
            sa.select(ClassSession.batch_id).where(ClassSession.session_date == today)
        )
        .scalars()
        .all()
    )

    existing_rows = (
        db.session.execute(
            sa.select(Notification).where(
                Notification.user_id == user.id,
                Notification.dedup_key.like(f"{today_prefix}%"),
            )
        )
        .scalars()
        .all()
    )
    existing_by_key = {n.dedup_key: n for n in existing_rows if n.dedup_key}

    changed = False
    for b in active_batches:
        key = f"{today_prefix}{b.id}"
        if b.id in marked_batch_ids:
            existing = existing_by_key.get(key)
            if existing is not None and existing.read_at is None:
                db.session.delete(existing)
                changed = True
            continue

        if key not in existing_by_key:
            db.session.add(
                Notification(
                    user_id=user.id,
                    title="Unmarked Batch Today",
                    message=(
                        f"{b.standard_name} · {b.batch_name} has not been "
                        "marked yet for today."
                    ),
                    dedup_key=key,
                )
            )
            changed = True

    if changed:
        db.session.commit()


def get_user_notifications(user: User, limit: int = 50) -> dict:
    if user.role == "staff":
        sync_staff_unmarked_notifications(user)

    rows = (
        db.session.execute(
            sa.select(Notification)
            .where(Notification.user_id == user.id)
            .order_by(Notification.created_at.desc(), Notification.id.desc())
            .limit(limit)
        )
        .scalars()
        .all()
    )
    unread_count = int(
        db.session.execute(
            sa.select(sa.func.count(Notification.id)).where(
                Notification.user_id == user.id,
                Notification.read_at.is_(None),
            )
        ).scalar_one()
    )
    return {
        "notifications": [serialize_notification(n) for n in rows],
        "unread_count": unread_count,
    }


def mark_all_notifications_read(user_id: uuid.UUID) -> int:
    now = _utcnow()
    result = db.session.execute(
        sa.update(Notification)
        .where(Notification.user_id == user_id, Notification.read_at.is_(None))
        .values(read_at=now)
    )
    db.session.commit()
    return int(result.rowcount or 0)


def mark_notification_read(user_id: uuid.UUID, notification_id: uuid.UUID) -> dict:
    notification = db.session.execute(
        sa.select(Notification).where(
            Notification.id == notification_id,
            Notification.user_id == user_id,
        )
    ).scalar_one_or_none()
    if notification is None:
        raise NotFoundError("Notification not found.")

    if notification.read_at is None:
        notification.read_at = _utcnow()
        db.session.commit()

    return serialize_notification(notification)
