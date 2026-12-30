import uuid
import sqlalchemy as sa

from app.extensions import db


class Standard(db.Model):
    """Academic standard / class level (e.g., 10th, 12th Science)."""

    __tablename__ = "standards"
    __table_args__ = (
        sa.Index("uq_standards_name_lower", sa.func.lower(sa.column("name")), unique=True),
    )

    id = db.Column(sa.Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name = db.Column(sa.String(100), nullable=False, unique=True)
    is_active = db.Column(
        sa.Boolean, nullable=False, default=True, server_default=sa.true()
    )

    batches = db.relationship("Batch", back_populates="standard")
    students = db.relationship("Student", back_populates="standard")


class Batch(db.Model):
    """Batch belonging to a specific Standard."""

    __tablename__ = "batches"
    __table_args__ = (
        sa.UniqueConstraint("standard_id", "name", name="uq_batches_standard_name"),
        sa.UniqueConstraint("id", "standard_id", name="uq_batches_id_standard_id"),
        sa.Index(
            "uq_batches_standard_name_lower",
            sa.column("standard_id"),
            sa.func.lower(sa.column("name")),
            unique=True,
        ),
    )

    id = db.Column(sa.Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name = db.Column(sa.String(100), nullable=False)
    standard_id = db.Column(
        sa.Uuid(as_uuid=True),
        sa.ForeignKey("standards.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    is_active = db.Column(
        sa.Boolean, nullable=False, default=True, server_default=sa.true()
    )

    standard = db.relationship("Standard", back_populates="batches")
    students = db.relationship(
        "Student",
        back_populates="batch",
        primaryjoin="and_(Student.batch_id == Batch.id, Student.standard_id == Batch.standard_id)",
        overlaps="students",
    )
