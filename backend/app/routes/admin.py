import uuid

from flask import Blueprint, current_app, g, jsonify, request

from app.extensions import limiter
from app.middleware.auth import role_required
from app.schemas.academic import (
    validate_batch_payload,
    validate_create_batch_payload,
    validate_create_standard_payload,
    validate_standard_payload,
)
from app.schemas.accounts import (
    validate_account_status_payload,
    validate_staff_payload,
    validate_student_payload,
)
from app.services.academic_service import (
    create_batch,
    create_standard,
    delete_batch,
    delete_standard,
    get_batch_or_404,
    get_standard_or_404,
    list_batches,
    list_standards,
    set_batch_status,
    set_standard_status,
    undo_batch,
    undo_standard,
    update_batch,
    update_standard,
)
from app.schemas.auth import validate_change_login_id_payload
from app.services.auth_service import (
    change_admin_login_id,
    issue_auth_cookies,
    serialize_user,
    serialize_user_profile,
)
from app.services.dashboard_service import get_admin_dashboard_stats
from app.services.history_service import list_entity_history
from app.services.staff_service import (
    create_staff,
    get_staff_by_id,
    list_staff,
    next_staff_code_preview,
    reset_staff_password,
    serialize_staff,
    undo_staff,
    update_staff,
    update_staff_status,
)
from app.services.student_service import (
    create_student,
    get_student_by_id,
    list_students,
    next_student_code_preview,
    reset_student_password,
    serialize_student,
    undo_student,
    update_student,
    update_student_status,
)
from app.utils.errors import ValidationError
from app.utils.pagination import parse_pagination_args

admin_bp = Blueprint("admin", __name__, url_prefix="/admin")


def _parse_active_only() -> bool:
    raw = request.args.get("active_only", "").strip().lower()
    return raw in {"1", "true", "yes"}


def _parse_optional_uuid(param_name: str) -> uuid.UUID | None:
    raw = request.args.get(param_name)
    if raw is None or raw.strip() == "":
        return None
    try:
        return uuid.UUID(raw.strip())
    except ValueError:
        raise ValidationError(
            f"Invalid {param_name} filter.",
            details={param_name: f"{param_name} must be a valid UUID."},
        )


def _parse_status_filter() -> str | None:
    raw = request.args.get("status", "").strip().lower()
    if raw in {"", "all"}:
        return None
    if raw in {"active", "inactive"}:
        return raw
    raise ValidationError(
        "Invalid status filter.",
        details={"status": "status must be active, inactive, or all."},
    )


@admin_bp.get("/dashboard")
@role_required("admin")
def dashboard():
    """Admin dashboard endpoint."""
    return (
        jsonify(
            {
                "message": "Admin workspace is ready.",
                "user": serialize_user(g.current_user),
            }
        ),
        200,
    )


@admin_bp.get("/dashboard/stats")
@role_required("admin")
def dashboard_stats():
    """Return live Student and Staff counts and recent accounts."""
    return jsonify(get_admin_dashboard_stats()), 200


@admin_bp.post("/profile/login-id")
@limiter.limit(lambda: current_app.config.get("LOGIN_RATE_LIMIT", "10 per minute"))
@role_required("admin")
def post_admin_change_login_id():
    """Update the signed-in Admin's Login ID after verifying current password, rotating active sessions."""
    new_login_id, current_password = validate_change_login_id_payload(
        request.get_json(silent=True)
    )
    user = change_admin_login_id(g.current_user, current_password, new_login_id)
    response = jsonify(
        {
            "user": serialize_user(user),
            "profile": serialize_user_profile(user),
            "message": "Login ID updated successfully.",
        }
    )
    issue_auth_cookies(response, user)
    return response, 200


# ── Standards & Batches (Stage 3 + Stage 5B) ─────────────────────────────────


@admin_bp.get("/standards")
@role_required("admin")
def get_standards():
    standards = list_standards(active_only=_parse_active_only())
    return jsonify({"standards": standards}), 200


@admin_bp.post("/standards")
@role_required("admin")
def post_standard():
    payload = validate_create_standard_payload(request.get_json(silent=True))
    standard = create_standard(**payload, actor_id=g.current_user.id)
    return jsonify({"standard": standard}), 201


@admin_bp.put("/standards/<uuid:standard_id>")
@role_required("admin")
def put_standard(standard_id: uuid.UUID):
    payload = validate_standard_payload(request.get_json(silent=True))
    standard = update_standard(
        standard_id,
        name=payload["name"],
        is_active=payload["is_active"],
        actor_id=g.current_user.id,
    )
    return jsonify({"standard": standard}), 200


@admin_bp.patch("/standards/<uuid:standard_id>/status")
@role_required("admin")
def patch_standard_status(standard_id: uuid.UUID):
    is_active = validate_account_status_payload(request.get_json(silent=True))
    standard = set_standard_status(standard_id, is_active, actor_id=g.current_user.id)
    return jsonify({"standard": standard}), 200


@admin_bp.delete("/standards/<uuid:standard_id>")
@role_required("admin")
def remove_standard(standard_id: uuid.UUID):
    delete_standard(standard_id, actor_id=g.current_user.id)
    return jsonify({"message": "Standard deleted successfully."}), 200


@admin_bp.get("/standards/<uuid:standard_id>/history")
@role_required("admin")
def get_standard_history(standard_id: uuid.UUID):
    get_standard_or_404(standard_id)
    return jsonify({"history": list_entity_history("standard", standard_id)}), 200


@admin_bp.post("/standards/<uuid:standard_id>/undo")
@role_required("admin")
def post_standard_undo(standard_id: uuid.UUID):
    standard = undo_standard(standard_id, actor_id=g.current_user.id)
    return jsonify({"standard": standard}), 200


@admin_bp.get("/batches")
@role_required("admin")
def get_batches():
    standard_id = _parse_optional_uuid("standard_id")
    batches = list_batches(standard_id=standard_id, active_only=_parse_active_only())
    return jsonify({"batches": batches}), 200


@admin_bp.post("/batches")
@role_required("admin")
def post_batch():
    payload = validate_create_batch_payload(request.get_json(silent=True))
    batch = create_batch(**payload, actor_id=g.current_user.id)
    return jsonify({"batch": batch}), 201


@admin_bp.put("/batches/<uuid:batch_id>")
@role_required("admin")
def put_batch(batch_id: uuid.UUID):
    payload = validate_batch_payload(request.get_json(silent=True))
    batch = update_batch(
        batch_id,
        name=payload["name"],
        standard_id=payload["standard_id"],
        is_active=payload["is_active"],
        actor_id=g.current_user.id,
    )
    return jsonify({"batch": batch}), 200


@admin_bp.patch("/batches/<uuid:batch_id>/status")
@role_required("admin")
def patch_batch_status(batch_id: uuid.UUID):
    is_active = validate_account_status_payload(request.get_json(silent=True))
    batch = set_batch_status(batch_id, is_active, actor_id=g.current_user.id)
    return jsonify({"batch": batch}), 200


@admin_bp.delete("/batches/<uuid:batch_id>")
@role_required("admin")
def remove_batch(batch_id: uuid.UUID):
    delete_batch(batch_id, actor_id=g.current_user.id)
    return jsonify({"message": "Batch deleted successfully."}), 200


@admin_bp.get("/batches/<uuid:batch_id>/history")
@role_required("admin")
def get_batch_history(batch_id: uuid.UUID):
    get_batch_or_404(batch_id)
    return jsonify({"history": list_entity_history("batch", batch_id)}), 200


@admin_bp.post("/batches/<uuid:batch_id>/undo")
@role_required("admin")
def post_batch_undo(batch_id: uuid.UUID):
    batch = undo_batch(batch_id, actor_id=g.current_user.id)
    return jsonify({"batch": batch}), 200


# ── Students (Stage 4 + Stage 5B) ────────────────────────────────────────────


@admin_bp.get("/students/next-code")
@role_required("admin")
def get_next_student_code():
    return jsonify(next_student_code_preview()), 200


@admin_bp.get("/students")
@role_required("admin")
def get_students():
    page, per_page = parse_pagination_args()
    students, pagination = list_students(
        search=request.args.get("search"),
        standard_id=_parse_optional_uuid("standard_id"),
        batch_id=_parse_optional_uuid("batch_id"),
        status=_parse_status_filter(),
        page=page,
        per_page=per_page,
    )
    return jsonify({"students": students, "pagination": pagination}), 200


@admin_bp.post("/students")
@role_required("admin")
def post_student():
    data = validate_student_payload(request.get_json(silent=True), is_create=True)
    student, credentials = create_student(data, actor_id=g.current_user.id)
    return jsonify({"student": student, "credentials": credentials}), 201


@admin_bp.get("/students/<uuid:student_id>")
@role_required("admin")
def get_student(student_id: uuid.UUID):
    student = get_student_by_id(student_id)
    return jsonify({"student": serialize_student(student)}), 200


@admin_bp.put("/students/<uuid:student_id>")
@role_required("admin")
def put_student(student_id: uuid.UUID):
    data = validate_student_payload(request.get_json(silent=True), is_create=False)
    student = update_student(student_id, data, actor_id=g.current_user.id)
    return jsonify({"student": student}), 200


@admin_bp.patch("/students/<uuid:student_id>/status")
@role_required("admin")
def patch_student_status(student_id: uuid.UUID):
    is_active = validate_account_status_payload(request.get_json(silent=True))
    student = update_student_status(student_id, is_active, actor_id=g.current_user.id)
    return jsonify({"student": student}), 200


@admin_bp.get("/students/<uuid:student_id>/history")
@role_required("admin")
def get_student_history(student_id: uuid.UUID):
    get_student_by_id(student_id)
    return jsonify({"history": list_entity_history("student", student_id)}), 200


@admin_bp.post("/students/<uuid:student_id>/undo")
@role_required("admin")
def post_student_undo(student_id: uuid.UUID):
    student = undo_student(student_id, actor_id=g.current_user.id)
    return jsonify({"student": student}), 200


@admin_bp.post("/students/<uuid:student_id>/reset-password")
@role_required("admin")
def post_student_reset_password(student_id: uuid.UUID):
    student, credentials = reset_student_password(student_id)
    return jsonify({"student": student, "credentials": credentials}), 200


# ── Staff (Stage 5 + Stage 5B) ───────────────────────────────────────────────


@admin_bp.get("/staff/next-code")
@role_required("admin")
def get_next_staff_code():
    return jsonify(next_staff_code_preview()), 200


@admin_bp.get("/staff")
@role_required("admin")
def get_staff_list():
    page, per_page = parse_pagination_args()
    staff_members, pagination = list_staff(
        search=request.args.get("search"),
        status=_parse_status_filter(),
        page=page,
        per_page=per_page,
    )
    return jsonify({"staff": staff_members, "pagination": pagination}), 200


@admin_bp.post("/staff")
@role_required("admin")
def post_staff():
    data = validate_staff_payload(request.get_json(silent=True), is_create=True)
    staff_member, credentials = create_staff(data, actor_id=g.current_user.id)
    return jsonify({"staff": staff_member, "credentials": credentials}), 201


@admin_bp.get("/staff/<uuid:staff_id>")
@role_required("admin")
def get_staff_member(staff_id: uuid.UUID):
    staff_member = get_staff_by_id(staff_id)
    return jsonify({"staff": serialize_staff(staff_member)}), 200


@admin_bp.put("/staff/<uuid:staff_id>")
@role_required("admin")
def put_staff_member(staff_id: uuid.UUID):
    data = validate_staff_payload(request.get_json(silent=True), is_create=False)
    staff_member = update_staff(staff_id, data, actor_id=g.current_user.id)
    return jsonify({"staff": staff_member}), 200


@admin_bp.patch("/staff/<uuid:staff_id>/status")
@role_required("admin")
def patch_staff_status(staff_id: uuid.UUID):
    is_active = validate_account_status_payload(request.get_json(silent=True))
    staff_member = update_staff_status(staff_id, is_active, actor_id=g.current_user.id)
    return jsonify({"staff": staff_member}), 200


@admin_bp.get("/staff/<uuid:staff_id>/history")
@role_required("admin")
def get_staff_history(staff_id: uuid.UUID):
    get_staff_by_id(staff_id)
    return jsonify({"history": list_entity_history("staff", staff_id)}), 200


@admin_bp.post("/staff/<uuid:staff_id>/undo")
@role_required("admin")
def post_staff_undo(staff_id: uuid.UUID):
    staff_member = undo_staff(staff_id, actor_id=g.current_user.id)
    return jsonify({"staff": staff_member}), 200


@admin_bp.post("/staff/<uuid:staff_id>/reset-password")
@role_required("admin")
def post_staff_reset_password(staff_id: uuid.UUID):
    staff_member, credentials = reset_staff_password(staff_id)
    return jsonify({"staff": staff_member, "credentials": credentials}), 200
