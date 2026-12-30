import uuid

import sqlalchemy as sa

from app.extensions import db
from app.models.user import utcnow

VALID_ATTENDANCE_STATUSES = ("present", "absent", "late")


class ClassSession(db.Model):
    """A dated attendance session for a specific batch (e.g., Morning, Evening)."""

    __tablename__ = "class_sessions"
    __table_args__ = (
        sa.UniqueConstraint(
            "batch_id",
            "session_date",
            "label",
            name="uq_class_sessions_batch_date_label",
        ),
        sa.Index("ix_class_sessions_batch_date", "batch_id", "session_date"),
        sa.Index(
            "uq_class_sessions_batch_date_label_lower",
            sa.column("batch_id"),
            sa.column("session_date"),
            sa.func.lower(sa.column("label")),
            unique=True,
        ),
    )

    id = db.Column(sa.Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    batch_id = db.Column(
        sa.Uuid(as_uuid=True),
        sa.ForeignKey("batches.id", ondelete="RESTRICT"),
        nullable=False,
    )
    session_date = db.Column(sa.Date, nullable=False)
    label = db.Column(sa.String(60), nullable=False)
    created_by = db.Column(
        sa.Uuid(as_uuid=True),
        db.ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    created_at = db.Column(
        sa.DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=sa.func.now(),
    )
    updated_at = db.Column(
        sa.DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        onupdate=utcnow,
        server_default=sa.func.now(),
    )

    batch = db.relationship("Batch")
    creator = db.relationship("User")
    records = db.relationship(
        "AttendanceRecord",
        back_populates="session",
        cascade="all, delete-orphan",
    )


class AttendanceRecord(db.Model):
    """Individual student attendance status within a ClassSession."""

    __tablename__ = "attendance_records"
    __table_args__ = (
        sa.UniqueConstraint(
            "session_id",
            "student_id",
            name="uq_attendance_records_session_student",
        ),
        sa.CheckConstraint(
            "status IN ('present', 'absent', 'late')",
            name="ck_attendance_records_status",
        ),
        sa.Index(
            "ix_attendance_records_student_session",
            "student_id",
            "session_id",
        ),
    )

    id = db.Column(sa.Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    session_id = db.Column(
        sa.Uuid(as_uuid=True),
        sa.ForeignKey("class_sessions.id", ondelete="CASCADE"),
        nullable=False,
    )
    student_id = db.Column(
        sa.Uuid(as_uuid=True),
        db.ForeignKey("students.id", ondelete="CASCADE"),
        nullable=False,
    )
    status = db.Column(sa.String(20), nullable=False)
    marked_by = db.Column(
        sa.Uuid(as_uuid=True),
        db.ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    marked_at = db.Column(
        sa.DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=sa.func.now(),
    )

    session = db.relationship("ClassSession", back_populates="records")
    student = db.relationship("Student")
    marker = db.relationship("User")
