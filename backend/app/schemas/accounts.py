from datetime import date
import re
import uuid

from app.schemas.auth import require_json_object, validate_password_strength
from app.utils.errors import ValidationError

_EMAIL_RE = re.compile(r"^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$")
_PHONE_RE = re.compile(r"^[+\d\s().\-]{7,25}$")
_CODE_RE = re.compile(r"^[A-Za-z0-9._\-]{3,30}$")
_LOGIN_RE = re.compile(r"^[A-Za-z0-9._\-@]{3,100}$")
_VALID_GENDERS = {"male", "female", "other"}


def _clean_optional_str(value) -> str | None:
    if value is None:
        return None
    if not isinstance(value, str):
        return None
    stripped = " ".join(value.strip().split())
    return stripped if stripped else None


def _validate_personal_fields(
    payload: dict,
    *,
    email_required: bool,
    errors: dict[str, str],
) -> dict:
    raw_name = payload.get("full_name")
    full_name = _clean_optional_str(raw_name)
    if not isinstance(raw_name, str) or not full_name or len(full_name) < 2 or len(full_name) > 120:
        errors["full_name"] = "Full name must be between 2 and 120 characters."

    raw_dob = payload.get("date_of_birth")
    dob: date | None = None
    if raw_dob is not None and raw_dob != "":
        if not isinstance(raw_dob, str):
            errors["date_of_birth"] = "Date of birth must be in YYYY-MM-DD format."
        else:
            try:
                dob = date.fromisoformat(raw_dob.strip())
                if dob > date.today() or dob.year < 1900:
                    errors["date_of_birth"] = "Enter a valid date of birth."
            except ValueError:
                errors["date_of_birth"] = "Date of birth must be in YYYY-MM-DD format."

    raw_gender = payload.get("gender")
    gender: str | None = None
    if raw_gender is not None and raw_gender != "":
        if not isinstance(raw_gender, str) or raw_gender.strip().lower() not in _VALID_GENDERS:
            errors["gender"] = "Gender must be male, female, or other."
        else:
            gender = raw_gender.strip().lower()

    raw_contact = payload.get("contact_number")
    contact_number = raw_contact.strip() if isinstance(raw_contact, str) else ""
    if not contact_number or not _PHONE_RE.match(contact_number):
        errors["contact_number"] = "Enter a valid contact number (7 to 25 characters)."

    raw_email = payload.get("email")
    email: str | None = None
    if raw_email is None or (isinstance(raw_email, str) and raw_email.strip() == ""):
        if email_required:
            errors["email"] = "Email address is required."
    elif not isinstance(raw_email, str):
        errors["email"] = "Enter a valid email address."
    else:
        candidate = raw_email.strip().lower()
        if len(candidate) > 255 or not _EMAIL_RE.match(candidate):
            errors["email"] = "Enter a valid email address."
        else:
            email = candidate

    raw_address = payload.get("address")
    address: str | None = None
    if raw_address is not None and raw_address != "":
        if not isinstance(raw_address, str):
            errors["address"] = "Address must be text."
        else:
            cleaned_addr = raw_address.strip()
            if len(cleaned_addr) > 500:
                errors["address"] = "Address must be 500 characters or fewer."
            elif cleaned_addr:
                address = cleaned_addr

    return {
        "full_name": full_name,
        "date_of_birth": dob,
        "gender": gender,
        "contact_number": contact_number,
        "email": email,
        "address": address,
    }


def _validate_login_and_status(
    payload: dict,
    *,
    is_create: bool,
    errors: dict[str, str],
) -> dict:
    raw_login = payload.get("login_id")
    login_id: str | None = None
    if raw_login is not None and (not isinstance(raw_login, str) or raw_login.strip() != ""):
        if not isinstance(raw_login, str):
            errors["login_id"] = "Login ID must be a string."
        else:
            candidate = raw_login.strip().lower()
            if not _LOGIN_RE.match(candidate):
                errors["login_id"] = (
                    "Login ID must be 3-100 characters (letters, numbers, ., _, -, @; no spaces)."
                )
            else:
                login_id = candidate

    raw_active = payload.get("is_active")
    is_active = True
    if raw_active is not None:
        if not isinstance(raw_active, bool):
            errors["is_active"] = "Active status must be true or false."
        else:
            is_active = raw_active

    result: dict = {"login_id": login_id, "is_active": is_active}

    if is_create:
        raw_gen = payload.get("generate_password")
        generate_password = True if raw_gen is None else raw_gen
        if not isinstance(generate_password, bool):
            errors["generate_password"] = "generate_password must be true or false."
            generate_password = True

        password = payload.get("password")
        confirm_password = payload.get("confirm_password")

        if not generate_password or (isinstance(password, str) and password != ""):
            if not isinstance(password, str) or not password:
                errors["password"] = "Password is required when manual password is selected."
            else:
                pw_err = validate_password_strength(password)
                if pw_err:
                    errors["password"] = pw_err
                if confirm_password != password:
                    errors["confirm_password"] = "Password confirmation does not match."
            result["manual_password"] = password if isinstance(password, str) else None
        else:
            result["manual_password"] = None

    return result


def _validate_code(
    payload: dict,
    *,
    field_name: str,
    label: str,
    required: bool,
    errors: dict[str, str],
) -> str | None:
    raw = payload.get(field_name)
    if raw is None or (isinstance(raw, str) and raw.strip() == ""):
        if required:
            errors[field_name] = f"{label} is required."
        return None
    if not isinstance(raw, str):
        errors[field_name] = f"{label} must be text."
        return None
    cleaned = raw.strip().upper()
    if not _CODE_RE.match(cleaned):
        errors[field_name] = (
            f"{label} must be 3-30 characters (letters, numbers, ., _, -; no spaces)."
        )
        return None
    return cleaned


def _validate_uuid_field(
    payload: dict,
    *,
    field_name: str,
    label: str,
    errors: dict[str, str],
) -> uuid.UUID | None:
    raw = payload.get(field_name)
    if not isinstance(raw, str) or not raw.strip():
        errors[field_name] = f"{label} is required."
        return None
    try:
        return uuid.UUID(raw.strip())
    except ValueError:
        errors[field_name] = f"Invalid {label.lower()}."
        return None


def validate_student_payload(data, *, is_create: bool) -> dict:
    payload = require_json_object(data)
    errors: dict[str, str] = {}

    personal = _validate_personal_fields(payload, email_required=False, errors=errors)
    account = _validate_login_and_status(payload, is_create=is_create, errors=errors)
    student_code = _validate_code(
        payload,
        field_name="student_code",
        label="Student ID",
        required=not is_create,
        errors=errors,
    )
    standard_id = _validate_uuid_field(
        payload, field_name="standard_id", label="Standard", errors=errors
    )
    batch_id = _validate_uuid_field(
        payload, field_name="batch_id", label="Batch", errors=errors
    )

    if errors:
        raise ValidationError("Invalid student details.", details=errors)

    return {
        **personal,
        **account,
        "student_code": student_code,
        "standard_id": standard_id,
        "batch_id": batch_id,
    }


def validate_staff_payload(data, *, is_create: bool) -> dict:
    payload = require_json_object(data)
    errors: dict[str, str] = {}

    personal = _validate_personal_fields(payload, email_required=True, errors=errors)
    account = _validate_login_and_status(payload, is_create=is_create, errors=errors)
    staff_code = _validate_code(
        payload,
        field_name="staff_code",
        label="Staff ID",
        required=not is_create,
        errors=errors,
    )

    raw_designation = payload.get("designation")
    designation: str | None = None
    if raw_designation is not None and raw_designation != "":
        if not isinstance(raw_designation, str):
            errors["designation"] = "Designation must be text."
        else:
            cleaned_des = " ".join(raw_designation.strip().split())
            if len(cleaned_des) > 100:
                errors["designation"] = "Designation must be 100 characters or fewer."
            elif cleaned_des:
                designation = cleaned_des

    if errors:
        raise ValidationError("Invalid staff details.", details=errors)

    return {
        **personal,
        **account,
        "staff_code": staff_code,
        "designation": designation,
    }


def validate_account_status_payload(data) -> bool:
    payload = require_json_object(data)
    is_active = payload.get("is_active")
    if not isinstance(is_active, bool):
        raise ValidationError(
            "Invalid account status.",
            details={"is_active": "is_active must be a boolean."},
        )
    return is_active
