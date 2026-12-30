import uuid

import sqlalchemy as sa

from app.extensions import db
from app.models.user import utcnow


class Notification(db.Model):
    """Per-user in-app notifications."""

    __tablename__ = "notifications"
    __table_args__ = (
        sa.Index("ix_notifications_user_created", "user_id", "created_at"),
        sa.UniqueConstraint("user_id", "dedup_key", name="uq_notifications_user_dedup"),
    )

    id = db.Column(sa.Uuid(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = db.Column(
        sa.Uuid(as_uuid=True),
        db.ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    title = db.Column(sa.String(150), nullable=False)
    message = db.Column(sa.Text, nullable=False)
    dedup_key = db.Column(sa.String(160), nullable=True)
    created_at = db.Column(
        sa.DateTime(timezone=True),
        nullable=False,
        default=utcnow,
        server_default=sa.func.now(),
    )
    read_at = db.Column(sa.DateTime(timezone=True), nullable=True)

    user = db.relationship("User")
