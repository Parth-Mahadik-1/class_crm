from datetime import date
import uuid

from flask import Blueprint, Response, g, jsonify, request

from app.middleware.auth import role_required
from app.schemas.attendance import validate_save_session_payload
from app.services.academic_service import list_standards
from app.services.attendance_service import (
    build_batch_register_csv,
    get_batch_attendance_register,
    get_batch_roster,
    get_class_session_detail,
    get_marking_sheet,
    list_class_sessions,
    list_staff_batches,
    save_class_session_attendance,
)
from app.services.auth_service import serialize_user
from app.utils.errors import ValidationError
from app.utils.pagination import parse_pagination_args

staff_bp = Blueprint("staff", __name__, url_prefix="/staff")


def _parse_optional_uuid(param_name: str) -> uuid.UUID | None:
    raw = request.args.get(param_name)
    if raw is None or raw.strip() == "":
        return None
    try:
        return uuid.UUID(raw.strip())
    except ValueError:
        raise ValidationError(
            f"Invalid {param_name}.",
            details={param_name: f"{param_name} must be a valid UUID."},
        )


def _parse_optional_date(param_name: str) -> date | None:
    raw = request.args.get(param_name)
    if raw is None or raw.strip() == "":
        return None
    try:
        return date.fromisoformat(raw.strip())
    except ValueError:
        raise ValidationError(
            f"Invalid {param_name}.",
            details={param_name: f"{param_name} must be YYYY-MM-DD."},
        )


def _parse_active_only(default: bool = True) -> bool:
    raw = request.args.get("active_only")
    if raw is None or raw.strip() == "":
        return default
    return raw.strip().lower() in {"1", "true", "yes"}


@staff_bp.get("/dashboard")
@role_required("staff")
def dashboard():
    """Staff placeholder dashboard endpoint."""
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


@staff_bp.get("/standards")
@role_required("staff", "admin")
def get_staff_standards():
    standards = list_standards(active_only=_parse_active_only(True))
    return jsonify({"standards": standards}), 200


@staff_bp.get("/batches")
@role_required("staff", "admin")
def get_staff_batches():
    batches = list_staff_batches(
        standard_id=_parse_optional_uuid("standard_id"),
        active_only=_parse_active_only(True),
        session_date=_parse_optional_date("date"),
    )
    return jsonify({"batches": batches}), 200


@staff_bp.get("/batches/<uuid:batch_id>/roster")
@role_required("staff", "admin")
def get_staff_batch_roster(batch_id: uuid.UUID):
    page, per_page = parse_pagination_args(default_per_page=100, max_per_page=500)
    roster = get_batch_roster(
        batch_id,
        active_only=_parse_active_only(True),
        page=page,
        per_page=per_page,
    )
    return jsonify(roster), 200


@staff_bp.get("/marking-sheet")
@role_required("staff", "admin")
def get_staff_marking_sheet():
    standard_id = _parse_optional_uuid("standard_id")
    if standard_id is None:
        raise ValidationError(
            "standard_id is required.",
            details={"standard_id": "standard_id must be a valid UUID."},
        )
    batch_id = _parse_optional_uuid("batch_id")
    session_date = _parse_optional_date("date") or date.today()
    if session_date > date.today():
        raise ValidationError(
            "Session date cannot be in the future.",
            details={"date": "Session date cannot be in the future."},
        )
    raw_label = request.args.get("label", "Morning")
    label = " ".join(raw_label.strip().split()) or "Morning"
    if len(label) > 60:
        raise ValidationError(
            "Session label must be 60 characters or fewer.",
            details={"label": "Label is too long."},
        )

    sheet = get_marking_sheet(
        standard_id=standard_id,
        batch_id=batch_id,
        session_date=session_date,
        label=label,
    )
    return jsonify(sheet), 200


@staff_bp.get("/sessions")
@role_required("staff", "admin")
def get_staff_sessions():
    page, per_page = parse_pagination_args(default_per_page=20, max_per_page=100)
    sessions, pagination = list_class_sessions(
        batch_id=_parse_optional_uuid("batch_id"),
        standard_id=_parse_optional_uuid("standard_id"),
        session_date=_parse_optional_date("date"),
        from_date=_parse_optional_date("from_date"),
        to_date=_parse_optional_date("to_date"),
        page=page,
        per_page=per_page,
    )
    return jsonify({"sessions": sessions, "pagination": pagination}), 200


@staff_bp.post("/sessions")
@role_required("staff", "admin")
def post_staff_session():
    data = validate_save_session_payload(request.get_json(silent=True), require_batch=True)
    detail, created = save_class_session_attendance(
        batch_id=data["batch_id"],
        session_date=data["session_date"],
        label=data["label"],
        records=data["records"],
        actor_id=g.current_user.id,
        expected_updated_at=data["expected_updated_at"],
        expect_new=data["expect_new"],
        force_overwrite=data["force_overwrite"],
    )
    return jsonify({**detail, "created": created}), 201 if created else 200


@staff_bp.get("/sessions/<uuid:session_id>")
@role_required("staff", "admin")
def get_staff_session(session_id: uuid.UUID):
    return jsonify(get_class_session_detail(session_id)), 200


@staff_bp.put("/sessions/<uuid:session_id>")
@role_required("staff", "admin")
def put_staff_session(session_id: uuid.UUID):
    data = validate_save_session_payload(request.get_json(silent=True), require_batch=False)
    detail, _ = save_class_session_attendance(
        batch_id=data["batch_id"],
        session_date=data["session_date"],
        label=data["label"],
        records=data["records"],
        actor_id=g.current_user.id,
        existing_session_id=session_id,
        expected_updated_at=data["expected_updated_at"],
        expect_new=data["expect_new"],
        force_overwrite=data["force_overwrite"],
    )
    return jsonify({**detail, "created": False}), 200


@staff_bp.get("/register")
@role_required("staff", "admin")
def get_staff_register():
    batch_id = _parse_optional_uuid("batch_id")
    if batch_id is None:
        raise ValidationError(
            "batch_id is required.",
            details={"batch_id": "batch_id must be a valid UUID."},
        )
    register = get_batch_attendance_register(
        batch_id=batch_id,
        standard_id=_parse_optional_uuid("standard_id"),
        period=request.args.get("period"),
        ref_date=_parse_optional_date("date"),
        from_date=_parse_optional_date("from_date"),
        to_date=_parse_optional_date("to_date"),
    )
    return jsonify(register), 200


def _parse_optional_int(param_name: str) -> int | None:
    raw = request.args.get(param_name)
    if raw is None or raw.strip() == "":
        return None
    try:
        return int(raw.strip())
    except ValueError:
        raise ValidationError(
            f"Invalid {param_name}.",
            details={param_name: f"{param_name} must be an integer."},
        )


@staff_bp.get("/register/export")
@role_required("staff", "admin")
def export_staff_register_csv():
    batch_id = _parse_optional_uuid("batch_id")
    if batch_id is None:
        raise ValidationError(
            "batch_id is required.",
            details={"batch_id": "batch_id must be a valid UUID."},
        )
    csv_bytes, filename = build_batch_register_csv(
        batch_id=batch_id,
        standard_id=_parse_optional_uuid("standard_id"),
        year=_parse_optional_int("year"),
        month=_parse_optional_int("month"),
        ref_date=_parse_optional_date("date"),
    )
    return Response(
        csv_bytes,
        status=200,
        mimetype="text/csv; charset=utf-8",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Cache-Control": "no-store",
        },
    )
