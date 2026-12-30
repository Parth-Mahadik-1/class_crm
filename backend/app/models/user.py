import uuid
from datetime import datetime, timezone

import sqlalchemy as sa
from werkzeug.security import check_password_hash, generate_password_hash

from app.extensions import db

VALID_ROLES = ("admin", "student", "staff")


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class User(db.Model):
    """Authentication and role record shared by Admin, Student, and Staff accounts."""

    __tablename__ = "users"
    __table_args__ = (
        sa.CheckConstraint(
            "role IN ('admin', 'student', 'staff')",
            name="ck_users_role",
        ),
        sa.Index("uq_users_login_id_lower", sa.func.lower(sa.column("login_id")), unique=True),
    )

    id = db.Column(sa.Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    login_id = db.Column(sa.String(100), nullable=False)
    password_hash = db.Column(sa.String(255), nullable=False)
    role = db.Column(sa.String(20), nullable=False, index=True)
    is_active = db.Column(
        sa.Boolean, nullable=False, default=True, server_default=sa.true()
    )
    must_change_password = db.Column(
        sa.Boolean, nullable=False, default=True, server_default=sa.true()
    )
    token_version = db.Column(
        sa.Integer, nullable=False, default=1, server_default="1"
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

    student = db.relationship(
        "Student", back_populates="user", uselist=False, cascade="all, delete-orphan"
    )
    staff = db.relationship(
        "Staff", back_populates="user", uselist=False, cascade="all, delete-orphan"
    )
    admin_profile = db.relationship(
        "AdminProfile",
        back_populates="user",
        uselist=False,
        cascade="all, delete-orphan",
    )

    def set_password(self, raw_password: str) -> None:
        self.password_hash = generate_password_hash(raw_password)

    def check_password(self, raw_password: str) -> bool:
        return check_password_hash(self.password_hash, raw_password)
