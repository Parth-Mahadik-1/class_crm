import uuid

import sqlalchemy as sa

from app.extensions import db
from app.models.user import utcnow

VALID_ENTITY_TYPES = ("student", "staff", "standard", "batch", "class_session")
VALID_HISTORY_ACTIONS = (
    "create",
    "update",
    "activate",
    "deactivate",
    "delete",
    "undo",
)


class ChangeHistory(db.Model):
    """Audit trail of create, update, status, delete, and undo actions."""

    __tablename__ = "change_history"
    __table_args__ = (
        sa.CheckConstraint(
            "entity_type IN ('student', 'staff', 'standard', 'batch', 'class_session')",
            name="ck_change_history_entity_type",
        ),
        sa.CheckConstraint(
            "action IN ('create', 'update', 'activate', 'deactivate', 'delete', 'undo')",
            name="ck_change_history_action",
        ),
        sa.Index(
            "ix_change_history_entity",
            "entity_type",
            "entity_id",
            "changed_at",
        ),
    )

    id = db.Column(sa.Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    entity_type = db.Column(sa.String(30), nullable=False)
    entity_id = db.Column(sa.Uuid(as_uuid=True), nullable=False)
    action = db.Column(sa.String(30), nullable=False)
    old_values = db.Column(sa.JSON, nullable=True)
    new_values = db.Column(sa.JSON, nullable=True)
    changed_by = db.Column(
        sa.Uuid(as_uuid=True),
        db.ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    changed_at = db.Column(
        sa.DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=sa.func.now(),
    )

    actor = db.relationship("User")
