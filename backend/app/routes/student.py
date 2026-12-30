from flask import Blueprint, g, jsonify, request

from app.middleware.auth import role_required
from app.schemas.attendance import validate_student_attendance_query
from app.services.attendance_service import get_student_attendance
from app.services.auth_service import serialize_user

student_bp = Blueprint("student", __name__, url_prefix="/student")


@student_bp.get("/dashboard")
@role_required("student")
def dashboard():
    """Student placeholder dashboard endpoint."""
    return (
        jsonify(
            {
                "message": (
                    "Your account has been created successfully. "
                    "Dashboard functionality will be available soon."
                ),
                "user": serialize_user(g.current_user),
            }
        ),
        200,
    )


@student_bp.get("/attendance")
@role_required("student")
def attendance():
    """Return attendance strictly for the signed-in student (week or month)."""
    period, _ref_date, start_date, end_date = validate_student_attendance_query(
        request.args.get("period"),
        request.args.get("date"),
    )
    payload = get_student_attendance(
        user_id=g.current_user.id,
        period=period,
        start_date=start_date,
        end_date=end_date,
    )
    return jsonify(payload), 200
