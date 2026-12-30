import uuid

from flask import Blueprint, g, jsonify

from app.middleware.auth import auth_required
from app.services.notification_service import (
    get_user_notifications,
    mark_all_notifications_read,
    mark_notification_read,
)

notifications_bp = Blueprint("notifications", __name__, url_prefix="/notifications")


@notifications_bp.get("")
@auth_required()
def list_notifications():
    """Return in-app notifications strictly for the signed-in user."""
    return jsonify(get_user_notifications(g.current_user)), 200


@notifications_bp.post("/read-all")
@auth_required()
def read_all():
    """Mark all unread notifications as read for the signed-in user."""
    updated = mark_all_notifications_read(g.current_user.id)
    return jsonify({"marked_read": updated}), 200


@notifications_bp.post("/<uuid:notification_id>/read")
@auth_required()
def read_one(notification_id: uuid.UUID):
    """Mark a single notification owned by the signed-in user as read."""
    notification = mark_notification_read(g.current_user.id, notification_id)
    return jsonify({"notification": notification}), 200
