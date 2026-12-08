"""Common date/time, string normalization, and input validation helpers."""

import re
from datetime import UTC, datetime

EMAIL_REGEX = re.compile(r"^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$")


def utcnow() -> datetime:
    """Return current UTC timestamp as naive datetime for SQLAlchemy defaults."""
    return datetime.now(UTC).replace(tzinfo=None)


def clean_str(val):
    if val is None:
        return None
    if not isinstance(val, str):
        val = str(val)
    cleaned = val.strip()
    return cleaned if cleaned else None


def validate_required_fields(data: dict, required_fields: list[str]) -> dict:
    errors = {}
    for field in required_fields:
        val = data.get(field)
        if val is None or (isinstance(val, str) and not val.strip()):
            errors[field] = f"{field} is required."
    return errors


def validate_email_value(email: str) -> tuple[bool, str]:
    cleaned = clean_str(email)
    if not cleaned:
        return False, "Email is required."
    if not EMAIL_REGEX.match(cleaned) or ".." in cleaned:
        return False, "Please provide a valid email address."
    return True, cleaned.lower()


def validate_password_value(password: str, min_len: int = 6) -> tuple[bool, str]:
    if not password or not isinstance(password, str) or len(password) < min_len:
        return False, f"Password must be at least {min_len} characters long."
    return True, password


def parse_status_filter(raw_status):
    if raw_status is None or raw_status == "":
        return None
    val = str(raw_status).strip().lower()
    if val in ("active", "true", "1"):
        return True
    if val in ("inactive", "false", "0"):
        return False
    return None


def parse_int_list(raw_value, field_name="ids"):
    if raw_value is None:
        return [], None
    if not isinstance(raw_value, list):
        return None, f"{field_name} must be a list of integers."
    parsed = []
    seen = set()
    for item in raw_value:
        if isinstance(item, bool):
            return None, f"{field_name} must contain valid integer IDs."
        try:
            int_val = int(item)
        except (TypeError, ValueError):
            return None, f"{field_name} must contain valid integer IDs."
        if int_val <= 0:
            return None, f"{field_name} must contain positive integer IDs."
        if int_val not in seen:
            seen.add(int_val)
            parsed.append(int_val)
    return parsed, None


def slugify_code(name: str, fallback: str = "CODE") -> str:
    cleaned = re.sub(r"[^A-Za-z0-9]+", "_", (name or "").strip()).strip("_").upper()
    return cleaned[:30] or fallback
