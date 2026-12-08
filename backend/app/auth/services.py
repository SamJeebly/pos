"""Authentication, session management, and user profile business logic."""

import os
import uuid

from flask import current_app
from sqlalchemy.exc import IntegrityError
from werkzeug.utils import secure_filename

from app.auth.models import TokenBlocklist
from app.companies.models import Company
from app.core.database import db
from app.core.exceptions import (
    ConflictException,
    ForbiddenException,
    UnauthorizedException,
    ValidationException,
)
from app.core.security import generate_access_token
from app.core.utils import clean_str, slugify_code
from app.roles.services import ensure_company_admin_role
from app.users.models import User

ALLOWED_AVATAR_EXTS = {".png", ".jpg", ".jpeg", ".webp", ".gif"}


class AuthService:
    """Handles registration, authentication, JWT revocation, profile, avatar, and password ops."""

    @staticmethod
    def register(data: dict) -> dict:
        company_name = data["company_name"]
        email = data["email"].lower()
        code = (
            data["company_code"].upper()
            if data.get("company_code")
            else slugify_code(company_name, fallback="COMP")
        )

        if Company.query.filter(db.func.lower(Company.name) == company_name.lower()).first():
            raise ConflictException(
                "A company with this name already exists.",
                errors={"company_name": "Duplicate company name."},
                code="DUPLICATE_COMPANY",
            )

        if Company.query.filter(db.func.lower(Company.code) == code.lower()).first():
            raise ConflictException(
                "A company with this code already exists.",
                errors={"company_code": "Duplicate company code."},
                code="DUPLICATE_COMPANY_CODE",
            )

        try:
            company = Company(
                name=company_name,
                code=code,
                email=email,
                phone=clean_str(data.get("phone")),
                address=clean_str(data.get("address")),
                is_active=True,
            )
            db.session.add(company)
            db.session.flush()

            admin_role = ensure_company_admin_role(company.id)

            if User.query.filter(db.func.lower(User.email) == email).first():
                db.session.rollback()
                raise ConflictException(
                    "An account with this email already exists.",
                    errors={"email": "Email already registered."},
                    code="DUPLICATE_EMAIL",
                )

            user = User(
                company_id=company.id,
                role_id=admin_role.id,
                name=data["name"],
                email=email,
                phone=clean_str(data.get("phone")),
                is_active=True,
            )
            user.set_password(data["password"])
            db.session.add(user)
            db.session.commit()
        except ConflictException:
            raise
        except IntegrityError as exc:
            db.session.rollback()
            raise ConflictException(
                f"Registration failed and was rolled back: {exc.orig}",
                code="REGISTRATION_CONFLICT",
            ) from exc
        except Exception:
            db.session.rollback()
            raise

        token, _ = generate_access_token(user)
        return {
            "access_token": token,
            "token_type": "Bearer",
            "user": user.to_dict(include_outlets=True, include_permissions=True),
        }

    @staticmethod
    def login(data: dict) -> dict:
        email = data["email"].lower()
        user = User.query.filter_by(email=email).first()
        if not user or not user.check_password(data["password"]):
            raise UnauthorizedException("Invalid email or password.", code="INVALID_CREDENTIALS")

        if not user.is_active:
            raise ForbiddenException(
                "Your account has been deactivated. Contact an administrator.",
                code="USER_INACTIVE",
            )

        if not user.role or not user.role.is_active:
            raise ForbiddenException("Your assigned role is inactive.", code="ROLE_INACTIVE")

        if not user.is_super_admin:
            if not user.company or not user.company.is_active:
                raise ForbiddenException(
                    "Your company account is inactive.",
                    code="COMPANY_INACTIVE",
                )

        token, _ = generate_access_token(user)
        return {
            "access_token": token,
            "token_type": "Bearer",
            "user": user.to_dict(include_outlets=True, include_permissions=True),
        }

    @staticmethod
    def logout(jwt_payload: dict) -> dict:
        jti = jwt_payload.get("jti")
        if jti and not TokenBlocklist.query.filter_by(jti=jti).first():
            db.session.add(TokenBlocklist(jti=jti))
            db.session.commit()
        return {"logged_out": True}

    @staticmethod
    def update_profile(user: User, data: dict) -> dict:
        if "name" in data:
            user.name = data["name"]
        if "phone" in data:
            user.phone = clean_str(data["phone"])
        db.session.commit()
        return user.to_dict(include_outlets=True, include_permissions=True)

    @staticmethod
    def get_avatars_directory() -> str:
        return os.path.join(current_app.instance_path, "uploads", "avatars")

    @classmethod
    def upload_avatar(cls, user: User, files) -> dict:
        if "avatar" not in files:
            raise ValidationException(
                'No image file uploaded (field "avatar" required).',
                code="MISSING_FILE",
            )

        file = files["avatar"]
        if not file or not file.filename:
            raise ValidationException("Please choose a valid image file.", code="EMPTY_FILENAME")

        ext = os.path.splitext(secure_filename(file.filename))[1].lower()
        if ext not in ALLOWED_AVATAR_EXTS:
            raise ValidationException(
                "Unsupported image format. Allowed: PNG, JPG, JPEG, WEBP, GIF.",
                code="INVALID_FILE_TYPE",
            )

        avatars_dir = cls.get_avatars_directory()
        os.makedirs(avatars_dir, exist_ok=True)
        filename = f"user_{user.id}_{uuid.uuid4().hex[:10]}{ext}"
        file.save(os.path.join(avatars_dir, filename))

        user.avatar_url = f"/api/auth/avatars/{filename}"
        db.session.commit()
        return user.to_dict(include_outlets=True, include_permissions=True)

    @staticmethod
    def change_password(user: User, data: dict) -> dict:
        if not user.check_password(data["current_password"]):
            raise ValidationException(
                "Current password is incorrect.",
                errors={"current_password": "Incorrect current password."},
                code="INVALID_CURRENT_PASSWORD",
            )
        if data["current_password"] == data["new_password"]:
            raise ValidationException(
                "New password must be different from your current password.",
                errors={"new_password": "Must differ from current password."},
                code="SAME_PASSWORD",
            )
        user.set_password(data["new_password"])
        db.session.commit()
        return {"password_changed": True}
