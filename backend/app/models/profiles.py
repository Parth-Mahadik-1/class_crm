import uuid
import sqlalchemy as sa

from app.extensions import db
from app.models.user import utcnow


class Student(db.Model):
    """Student profile linked 1-to-1 to a User account."""

    __tablename__ = "students"
    __table_args__ = (
        sa.CheckConstraint(
            "gender IS NULL OR gender IN ('male', 'female', 'other')",
            name="ck_students_gender",
        ),
        sa.ForeignKeyConstraint(
            ["batch_id", "standard_id"],
            ["batches.id", "batches.standard_id"],
            name="fk_students_batch_belongs_to_standard",
            ondelete="RESTRICT",
        ),
    )

    id = db.Column(sa.Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = db.Column(
        sa.Uuid(as_uuid=True),
        sa.ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
    )
    student_code = db.Column(sa.String(30), nullable=False, unique=True)
    full_name = db.Column(sa.String(120), nullable=False)
    date_of_birth = db.Column(sa.Date, nullable=True)
    gender = db.Column(sa.String(20), nullable=True)
    contact_number = db.Column(sa.String(30), nullable=False)
    email = db.Column(sa.String(255), nullable=True)
    address = db.Column(sa.Text, nullable=True)
    standard_id = db.Column(
        sa.Uuid(as_uuid=True),
        sa.ForeignKey("standards.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    batch_id = db.Column(
        sa.Uuid(as_uuid=True),
        sa.ForeignKey("batches.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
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

    user = db.relationship("User", back_populates="student")
    standard = db.relationship("Standard", back_populates="students", overlaps="batch,students")
    batch = db.relationship(
        "Batch",
        back_populates="students",
        primaryjoin="and_(Student.batch_id == Batch.id, Student.standard_id == Batch.standard_id)",
        overlaps="standard,students",
    )


class Staff(db.Model):
    """Staff profile linked 1-to-1 to a User account."""

    __tablename__ = "staff"
    __table_args__ = (
        sa.CheckConstraint(
            "gender IS NULL OR gender IN ('male', 'female', 'other')",
            name="ck_staff_gender",
        ),
    )

    id = db.Column(sa.Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = db.Column(
        sa.Uuid(as_uuid=True),
        sa.ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
    )
    staff_code = db.Column(sa.String(30), nullable=False, unique=True)
    full_name = db.Column(sa.String(120), nullable=False)
    date_of_birth = db.Column(sa.Date, nullable=True)
    gender = db.Column(sa.String(20), nullable=True)
    contact_number = db.Column(sa.String(30), nullable=False)
    email = db.Column(sa.String(255), nullable=False)
    address = db.Column(sa.Text, nullable=True)
    designation = db.Column(sa.String(100), nullable=True)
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

    user = db.relationship("User", back_populates="staff")


class AdminProfile(db.Model):
    """Admin profile linked 1-to-1 to an admin User account."""

    __tablename__ = "admin_profiles"

    id = db.Column(sa.Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = db.Column(
        sa.Uuid(as_uuid=True),
        sa.ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
    )
    full_name = db.Column(sa.String(120), nullable=False)
    email = db.Column(sa.String(255), nullable=True)

    user = db.relationship("User", back_populates="admin_profile")
