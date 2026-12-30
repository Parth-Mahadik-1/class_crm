import calendar
from datetime import date, datetime, timedelta
import uuid

from app.models.attendance import VALID_ATTENDANCE_STATUSES
from app.schemas.auth import require_json_object
from app.utils.errors import ValidationError


def validate_save_session_payload(
    data,
    *,
    require_batch: bool = True,
) -> dict:
    payload = require_json_object(data)
    errors: dict[str, str] = {}

    batch_id: uuid.UUID | None = None
    raw_batch = payload.get("batch_id")
    if require_batch:
        if not isinstance(raw_batch, str) or not raw_batch.strip():
            errors["batch_id"] = "Batch is required."
        else:
            try:
                batch_id = uuid.UUID(raw_batch.strip())
            except ValueError:
                errors["batch_id"] = "Invalid batch identifier."
    elif raw_batch is not None and raw_batch != "":
        try:
            batch_id = uuid.UUID(str(raw_batch).strip())
        except ValueError:
            errors["batch_id"] = "Invalid batch identifier."

    session_date: date | None = None
    raw_date = payload.get("session_date")
    if not isinstance(raw_date, str) or not raw_date.strip():
        errors["session_date"] = "Session date is required."
    else:
        try:
            session_date = date.fromisoformat(raw_date.strip())
            if session_date > date.today():
                errors["session_date"] = "Session date cannot be in the future."
            elif session_date.year < 2000:
                errors["session_date"] = "Session date is out of range."
        except ValueError:
            errors["session_date"] = "Session date must be in YYYY-MM-DD format."

    raw_label = payload.get("label")
    label = ""
    if not isinstance(raw_label, str):
        errors["label"] = "Session label is required."
    else:
        label = " ".join(raw_label.strip().split())
        if len(label) < 1 or len(label) > 60:
            errors["label"] = "Session label must be between 1 and 60 characters."

    raw_records = payload.get("records")
    parsed_records: list[dict] = []
    if not isinstance(raw_records, list) or len(raw_records) == 0:
        errors["records"] = "At least one attendance record is required."
    else:
        seen_students: set[uuid.UUID] = set()
        for idx, item in enumerate(raw_records):
            if not isinstance(item, dict):
                errors["records"] = f"Record at index {idx} must be an object."
                break
            raw_sid = item.get("student_id")
            raw_status = item.get("status")
            try:
                sid = uuid.UUID(str(raw_sid).strip())
            except (TypeError, ValueError):
                errors["records"] = f"Invalid student_id at index {idx}."
                break
            if sid in seen_students:
                errors["records"] = "Duplicate student_id in attendance records."
                break
            if raw_status not in VALID_ATTENDANCE_STATUSES:
                errors["records"] = (
                    f"Invalid status at index {idx}; must be present, absent, or late."
                )
                break
            seen_students.add(sid)
            parsed_records.append({"student_id": sid, "status": raw_status})

    raw_expected_updated = payload.get("expected_updated_at")
    expected_updated_at: datetime | None = None
    if raw_expected_updated is not None and raw_expected_updated != "":
        if not isinstance(raw_expected_updated, str):
            errors["expected_updated_at"] = "Invalid expected_updated_at value."
        else:
            try:
                expected_updated_at = datetime.fromisoformat(
                    raw_expected_updated.strip().replace("Z", "+00:00")
                )
            except ValueError:
                errors["expected_updated_at"] = (
                    "expected_updated_at must be a valid ISO timestamp."
                )

    expect_new = bool(payload.get("expect_new", False))
    force_overwrite = bool(payload.get("force_overwrite", False))

    if errors:
        raise ValidationError("Invalid attendance session input.", details=errors)

    return {
        "batch_id": batch_id,
        "session_date": session_date,
        "label": label,
        "records": parsed_records,
        "expected_updated_at": expected_updated_at,
        "expect_new": expect_new,
        "force_overwrite": force_overwrite,
    }


def validate_student_attendance_query(
    period_raw: str | None,
    date_raw: str | None,
) -> tuple[str, date, date, date]:
    period = (period_raw or "month").strip().lower()
    if period not in {"week", "month"}:
        raise ValidationError(
            "Invalid period.",
            details={"period": "period must be 'week' or 'month'."},
        )

    if date_raw is None or date_raw.strip() == "":
        ref_date = date.today()
    else:
        try:
            ref_date = date.fromisoformat(date_raw.strip())
        except ValueError:
            raise ValidationError(
                "Invalid date.",
                details={"date": "date must be in YYYY-MM-DD format."},
            )

    if period == "week":
        start_date = ref_date - timedelta(days=ref_date.weekday())
        end_date = start_date + timedelta(days=6)
    else:
        _, last_day = calendar.monthrange(ref_date.year, ref_date.month)
        start_date = ref_date.replace(day=1)
        end_date = ref_date.replace(day=last_day)

    return period, ref_date, start_date, end_date
