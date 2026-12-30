import sqlalchemy as sa
from sqlalchemy.orm import joinedload

from app.extensions import db
from app.models import Staff, Student, User


def get_admin_dashboard_stats(recent_limit: int = 8) -> dict:
    """Return live Student/Staff totals, active counts, and recently created accounts."""
    total_students = int(
        db.session.execute(sa.select(sa.func.count(Student.id))).scalar_one()
    )
    active_students = int(
        db.session.execute(
            sa.select(sa.func.count(Student.id))
            .join(Student.user)
            .where(User.is_active.is_(True))
        ).scalar_one()
    )
    total_staff = int(
        db.session.execute(sa.select(sa.func.count(Staff.id))).scalar_one()
    )
    active_staff = int(
        db.session.execute(
            sa.select(sa.func.count(Staff.id))
            .join(Staff.user)
            .where(User.is_active.is_(True))
        ).scalar_one()
    )

    recent_students = (
        db.session.execute(
            sa.select(Student)
            .join(Student.user)
            .options(joinedload(Student.user))
            .order_by(Student.created_at.desc())
            .limit(recent_limit)
        )
        .scalars()
        .all()
    )
    recent_staff = (
        db.session.execute(
            sa.select(Staff)
            .join(Staff.user)
            .options(joinedload(Staff.user))
            .order_by(Staff.created_at.desc())
            .limit(recent_limit)
        )
        .scalars()
        .all()
    )

    combined = [
        {
            "id": str(stu.id),
            "code": stu.student_code,
            "full_name": stu.full_name,
            "login_id": stu.user.login_id,
            "role": "student",
            "is_active": stu.user.is_active,
            "must_change_password": stu.user.must_change_password,
            "created_at": stu.created_at.isoformat() if stu.created_at else None,
        }
        for stu in recent_students
    ] + [
        {
            "id": str(stf.id),
            "code": stf.staff_code,
            "full_name": stf.full_name,
            "login_id": stf.user.login_id,
            "role": "staff",
            "is_active": stf.user.is_active,
            "must_change_password": stf.user.must_change_password,
            "created_at": stf.created_at.isoformat() if stf.created_at else None,
        }
        for stf in recent_staff
    ]

    combined.sort(key=lambda item: item["created_at"] or "", reverse=True)

    return {
        "total_students": total_students,
        "active_students": active_students,
        "total_staff": total_staff,
        "active_staff": active_staff,
        "recently_created_accounts": combined[:recent_limit],
    }
