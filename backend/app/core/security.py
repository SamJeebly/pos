"""JWT authentication, RBAC permission decorators, and multi-tenant isolation guards."""

import uuid
from datetime import UTC, datetime
from functools import wraps

import jwt
from flask import current_app, g, request

from app.core.database import db
from app.core.exceptions import ForbiddenException, ValidationException
from app.core.responses import error_response


def generate_access_token(user) -> tuple[str, str]:
    now = datetime.now(UTC)
    exp = now + current_app.config["JWT_EXPIRES_DELTA"]
    jti = uuid.uuid4().hex
    payload = {
        "sub": str(user.id),
        "jti": jti,
        "iat": int(now.timestamp()),
        "exp": int(exp.timestamp()),
        "company_id": user.company_id,
        "role_code": user.role.code if user.role else None,
    }
    token = jwt.encode(payload, current_app.config["JWT_SECRET_KEY"], algorithm="HS256")
    return token, jti


def extract_bearer_token():
    auth_header = request.headers.get("Authorization", "")
    if not auth_header:
        return None
    parts = auth_header.split()
    if len(parts) == 2 and parts[0].lower() == "bearer":
        return parts[1].strip()
    return None


def decode_access_token(token: str):
    return jwt.decode(
        token,
        current_app.config["JWT_SECRET_KEY"],
        algorithms=["HS256"],
    )


def load_authenticated_user():
    from app.auth.models import TokenBlocklist
    from app.users.models import User

    token = extract_bearer_token()
    if not token:
        return (
            None,
            None,
            error_response("Authentication token is required.", 401, code="AUTH_REQUIRED"),
        )

    try:
        payload = decode_access_token(token)
    except jwt.ExpiredSignatureError:
        return (
            None,
            None,
            error_response("Session expired. Please log in again.", 401, code="TOKEN_EXPIRED"),
        )
    except jwt.InvalidTokenError:
        return (
            None,
            None,
            error_response("Invalid authentication token.", 401, code="TOKEN_INVALID"),
        )

    jti = payload.get("jti")
    if jti and db.session.query(TokenBlocklist.id).filter_by(jti=jti).first():
        return (
            None,
            None,
            error_response(
                "Session has been logged out. Please log in again.",
                401,
                code="TOKEN_REVOKED",
            ),
        )

    try:
        user_id = int(payload.get("sub"))
    except (TypeError, ValueError):
        return None, None, error_response("Invalid token subject.", 401, code="TOKEN_INVALID")

    user = db.session.get(User, user_id)
    if not user:
        return (
            None,
            None,
            error_response("Authenticated user no longer exists.", 401, code="USER_NOT_FOUND"),
        )

    if not user.is_active:
        return (
            None,
            None,
            error_response(
                "Your account is inactive. Contact an administrator.",
                403,
                code="USER_INACTIVE",
            ),
        )

    if not user.role or not user.role.is_active:
        return (
            None,
            None,
            error_response("Your assigned role is inactive.", 403, code="ROLE_INACTIVE"),
        )

    if not user.is_super_admin:
        if not user.company_id or not user.company:
            return (
                None,
                None,
                error_response(
                    "User is not associated with a valid company.",
                    403,
                    code="COMPANY_MISSING",
                ),
            )
        if not user.company.is_active:
            return (
                None,
                None,
                error_response("Your company account is inactive.", 403, code="COMPANY_INACTIVE"),
            )

    return user, payload, None


def require_auth(fn):
    @wraps(fn)
    def wrapper(*args, **kwargs):
        user, payload, err = load_authenticated_user()
        if err:
            return err
        g.current_user = user
        g.jwt_payload = payload
        return fn(*args, **kwargs)

    return wrapper


def require_super_admin(fn):
    @wraps(fn)
    @require_auth
    def wrapper(*args, **kwargs):
        if not g.current_user.is_super_admin:
            return error_response(
                "Super Admin access is required for this action.",
                403,
                code="SUPER_ADMIN_ONLY",
            )
        return fn(*args, **kwargs)

    return wrapper


def require_company_user(fn):
    @wraps(fn)
    @require_auth
    def wrapper(*args, **kwargs):
        if g.current_user.is_super_admin or not g.current_user.company_id:
            return error_response(
                "This endpoint requires a company-scoped user account.",
                403,
                code="COMPANY_CONTEXT_REQUIRED",
            )
        return fn(*args, **kwargs)

    return wrapper


def require_permission(*required_permissions: str):
    def decorator(fn):
        @wraps(fn)
        @require_auth
        def wrapper(*args, **kwargs):
            user = g.current_user
            if user.is_super_admin:
                return fn(*args, **kwargs)
            user_perms = set(user.permissions)
            if not any(p in user_perms for p in required_permissions):
                return error_response(
                    f"Permission denied. Required: {', '.join(required_permissions)}.",
                    403,
                    code="PERMISSION_DENIED",
                )
            return fn(*args, **kwargs)

        return wrapper

    return decorator


def is_outlet_scoped_user(user) -> bool:
    if user.is_super_admin or user.is_company_admin:
        return False
    if len(user.assigned_outlet_ids) > 0:
        return True
    perms = set(user.permissions)
    is_broad_manager = "user.create" in perms or "role.create" in perms or "outlet.create" in perms
    return not is_broad_manager


def get_allowed_outlet_ids(user):
    if not is_outlet_scoped_user(user):
        return None
    return set(user.assigned_outlet_ids)


def assert_same_company_payload(data: dict, user) -> None:
    """Reject spoofed cross-company company_id fields inside request payloads."""
    if user.is_super_admin:
        return
    if "company_id" in data and data["company_id"] not in (None, ""):
        try:
            supplied = int(data["company_id"])
        except (TypeError, ValueError) as exc:
            raise ValidationException("Invalid company_id.", code="INVALID_COMPANY_ID") from exc
        if supplied != user.company_id:
            raise ForbiddenException(
                "Cross-company operations are forbidden. "
                "Company context is derived from your login.",
                code="TENANT_ISOLATION_VIOLATION",
            )
