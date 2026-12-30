from app.utils.errors import AppError, ValidationError


def require_json_object(data) -> dict:
    if not isinstance(data, dict):
        raise AppError("Request body must be a JSON object.", status_code=400, code="INVALID_JSON")
    return data


def validate_password_strength(password: str) -> str | None:
    if not isinstance(password, str) or len(password) < 8 or len(password) > 128:
        return "Password must be between 8 and 128 characters."
    if not any(ch.isupper() for ch in password):
        return "Password must include at least one uppercase letter."
    if not any(ch.islower() for ch in password):
        return "Password must include at least one lowercase letter."
    if not any(ch.isdigit() for ch in password):
        return "Password must include at least one number."
    return None


def validate_login_payload(data) -> tuple[str, str]:
    payload = require_json_object(data)
    errors: dict[str, str] = {}

    raw_login_id = payload.get("login_id")
    if not isinstance(raw_login_id, str):
        errors["login_id"] = "Login ID is required."
        login_id = ""
    else:
        login_id = raw_login_id.strip().lower()
        if not login_id or len(login_id) > 100 or any(ch.isspace() for ch in login_id):
            errors["login_id"] = "Enter a valid Login ID without spaces."

    password = payload.get("password")
    if not isinstance(password, str) or len(password) == 0 or len(password) > 128:
        errors["password"] = "Password is required."

    if errors:
        raise ValidationError("Invalid login input.", details=errors)

    return login_id, password  # type: ignore[return-value]


def validate_change_password_payload(data) -> tuple[str, str]:
    payload = require_json_object(data)
    errors: dict[str, str] = {}

    current_password = payload.get("current_password")
    if not isinstance(current_password, str) or not current_password or len(current_password) > 128:
        errors["current_password"] = "Current password is required."

    new_password = payload.get("new_password")
    if not isinstance(new_password, str):
        errors["new_password"] = "New password is required."
    else:
        strength_error = validate_password_strength(new_password)
        if strength_error:
            errors["new_password"] = strength_error
        elif isinstance(current_password, str) and new_password == current_password:
            errors["new_password"] = "New password must be different from your current password."

    confirm_password = payload.get("confirm_password")
    if confirm_password != new_password:
        errors["confirm_password"] = "Password confirmation does not match."

    if errors:
        raise ValidationError("Invalid password change input.", details=errors)

    return current_password, new_password  # type: ignore[return-value]


def validate_change_login_id_payload(data) -> tuple[str, str]:
    payload = require_json_object(data)
    errors: dict[str, str] = {}

    raw_login_id = payload.get("login_id")
    if not isinstance(raw_login_id, str):
        errors["login_id"] = "New Login ID is required."
        new_login_id = ""
    else:
        new_login_id = raw_login_id.strip().lower()
        if (
            len(new_login_id) < 3
            or len(new_login_id) > 100
            or any(ch.isspace() for ch in new_login_id)
        ):
            errors["login_id"] = "Login ID must be 3-100 characters without spaces."

    current_password = payload.get("current_password")
    if not isinstance(current_password, str) or not current_password or len(current_password) > 128:
        errors["current_password"] = "Current password is required."

    if errors:
        raise ValidationError("Invalid Login ID update input.", details=errors)

    return new_login_id, current_password  # type: ignore[return-value]
