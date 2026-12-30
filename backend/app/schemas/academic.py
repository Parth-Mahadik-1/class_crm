import uuid

from app.schemas.auth import require_json_object
from app.utils.errors import ValidationError


def _parse_optional_bool(value, field_name: str, errors: dict[str, str], default: bool = True) -> bool:
    if value is None:
        return default
    if not isinstance(value, bool):
        errors[field_name] = f"{field_name} must be true or false."
        return default
    return value


def validate_standard_payload(data, *, default_active: bool = True) -> dict:
    payload = require_json_object(data)
    errors: dict[str, str] = {}

    raw_name = payload.get("name")
    if not isinstance(raw_name, str):
        errors["name"] = "Standard name is required."
        name = ""
    else:
        name = " ".join(raw_name.strip().split())
        if len(name) < 1 or len(name) > 100:
            errors["name"] = "Standard name must be between 1 and 100 characters."

    is_active = _parse_optional_bool(
        payload.get("is_active"), "is_active", errors, default=default_active
    )

    if errors:
        raise ValidationError("Invalid standard input.", details=errors)

    return {"name": name, "is_active": is_active}


def validate_create_standard_payload(data) -> dict:
    return validate_standard_payload(data, default_active=True)


def validate_batch_payload(data, *, default_active: bool = True) -> dict:
    payload = require_json_object(data)
    errors: dict[str, str] = {}

    raw_name = payload.get("name")
    if not isinstance(raw_name, str):
        errors["name"] = "Batch name is required."
        name = ""
    else:
        name = " ".join(raw_name.strip().split())
        if len(name) < 1 or len(name) > 100:
            errors["name"] = "Batch name must be between 1 and 100 characters."

    raw_standard_id = payload.get("standard_id")
    standard_id: uuid.UUID | None = None
    if not isinstance(raw_standard_id, str) or not raw_standard_id.strip():
        errors["standard_id"] = "Standard is required."
    else:
        try:
            standard_id = uuid.UUID(raw_standard_id.strip())
        except ValueError:
            errors["standard_id"] = "Invalid standard identifier."

    is_active = _parse_optional_bool(
        payload.get("is_active"), "is_active", errors, default=default_active
    )

    if errors:
        raise ValidationError("Invalid batch input.", details=errors)

    return {"name": name, "standard_id": standard_id, "is_active": is_active}


def validate_create_batch_payload(data) -> dict:
    return validate_batch_payload(data, default_active=True)
