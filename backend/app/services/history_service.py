from datetime import date, datetime
import uuid

import sqlalchemy as sa

from app.extensions import db
from app.models import AdminProfile, ChangeHistory, User
from app.utils.errors import AppError

_FORBIDDEN_KEYS = {
    "password",
    "password_hash",
    "temporary_password",
    "confirm_password",
    "token_version",
}


def _json_safe(value):
    if isinstance(value, (uuid.UUID, date, datetime)):
        return str(value) if isinstance(value, uuid.UUID) else value.isoformat()
    if isinstance(value, dict):
        return sanitize_snapshot(value)
    if isinstance(value, list):
        return [_json_safe(v) for v in value]
    return value


def sanitize_snapshot(values: dict | None) -> dict | None:
    if values is None:
        return None
    return {
        k: _json_safe(v)
        for k, v in values.items()
        if k.lower() not in _FORBIDDEN_KEYS
    }


def record_change(
    *,
    entity_type: str,
    entity_id: uuid.UUID,
    action: str,
    old_values: dict | None,
    new_values: dict | None,
    changed_by: uuid.UUID | None,
) -> ChangeHistory:
    """Add a sanitized ChangeHistory row into the current DB session."""
    entry = ChangeHistory(
        entity_type=entity_type,
        entity_id=entity_id,
        action=action,
        old_values=sanitize_snapshot(old_values),
        new_values=sanitize_snapshot(new_values),
        changed_by=changed_by,
    )
    db.session.add(entry)
    return entry


def list_entity_history(entity_type: str, entity_id: uuid.UUID) -> list[dict]:
    stmt = (
        sa.select(ChangeHistory, User.login_id, AdminProfile.full_name)
        .outerjoin(User, ChangeHistory.changed_by == User.id)
        .outerjoin(AdminProfile, AdminProfile.user_id == User.id)
        .where(
            ChangeHistory.entity_type == entity_type,
            ChangeHistory.entity_id == entity_id,
        )
        .order_by(ChangeHistory.changed_at.desc(), ChangeHistory.id.desc())
    )
    rows = db.session.execute(stmt).all()
    return [
        {
            "id": str(entry.id),
            "entity_type": entry.entity_type,
            "entity_id": str(entry.entity_id),
            "action": entry.action,
            "old_values": entry.old_values,
            "new_values": entry.new_values,
            "changed_by": str(entry.changed_by) if entry.changed_by else None,
            "changed_by_login_id": login_id,
            "changed_by_name": full_name or login_id or "System",
            "changed_at": entry.changed_at.isoformat() if entry.changed_at else None,
        }
        for entry, login_id, full_name in rows
    ]


def get_latest_undoable_entry(entity_type: str, entity_id: uuid.UUID) -> ChangeHistory:
    stmt = (
        sa.select(ChangeHistory)
        .where(
            ChangeHistory.entity_type == entity_type,
            ChangeHistory.entity_id == entity_id,
        )
        .order_by(ChangeHistory.changed_at.desc(), ChangeHistory.id.desc())
        .limit(1)
    )
    latest = db.session.execute(stmt).scalar_one_or_none()
    if latest is None or latest.action in ("create", "delete") or not latest.old_values:
        raise AppError(
            "No editable change is available to undo for this record.",
            status_code=400,
            code="NOTHING_TO_UNDO",
        )
    return latest
