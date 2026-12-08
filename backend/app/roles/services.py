"""Business logic for RBAC roles, permissions, and system-role provisioning."""

from app.core.crud import BaseCRUDService
from app.core.database import db
from app.core.exceptions import ConflictException, ForbiddenException, ValidationException
from app.core.permissions import (
    ALL_PERMISSION_CODES,
    COMPANY_PERMISSION_CODES,
    SYSTEM_ROLE_COMPANY_ADMIN,
    SYSTEM_ROLE_SUPER_ADMIN,
    get_catalogue_for_user,
)
from app.core.utils import clean_str, slugify_code
from app.roles.models import Role, RolePermission


def ensure_super_admin_role() -> Role:
    role = Role.query.filter_by(
        code=SYSTEM_ROLE_SUPER_ADMIN,
        is_system=True,
        company_id=None,
    ).first()
    if not role:
        role = Role(
            company_id=None,
            name="Super Admin",
            code=SYSTEM_ROLE_SUPER_ADMIN,
            description="Global system administrator with full access across all companies.",
            is_system=True,
            is_active=True,
        )
        db.session.add(role)
        db.session.flush()

    existing = {rp.permission_code for rp in role.permissions}
    for code in sorted(ALL_PERMISSION_CODES):
        if code not in existing:
            db.session.add(RolePermission(role_id=role.id, permission_code=code))
    db.session.flush()
    return role


def ensure_company_admin_role(company_id: int, created_by: int | None = None) -> Role:
    role = Role.query.filter_by(
        company_id=company_id,
        code=SYSTEM_ROLE_COMPANY_ADMIN,
        is_system=True,
    ).first()
    if not role:
        role = Role(
            company_id=company_id,
            name="Company Admin",
            code=SYSTEM_ROLE_COMPANY_ADMIN,
            description="System role with full access to all modules within the company.",
            is_system=True,
            is_active=True,
            created_by=created_by,
        )
        db.session.add(role)
        db.session.flush()

    existing = {rp.permission_code for rp in role.permissions}
    for code in sorted(COMPANY_PERMISSION_CODES):
        if code not in existing:
            db.session.add(RolePermission(role_id=role.id, permission_code=code))
    db.session.flush()
    return role


class RoleService(BaseCRUDService):
    model = Role
    resource_name = "Role"
    tenant_scoped = True
    default_per_page = 20
    search_fields = (Role.name, Role.code, Role.description)
    status_field = "is_active"
    sort_map = {
        "name": Role.name,
        "code": Role.code,
        "type": Role.is_system,
        "is_system": Role.is_system,
        "status": Role.is_active,
        "is_active": Role.is_active,
        "created_at": Role.created_at,
    }
    default_order = [Role.is_system.desc(), Role.name.asc()]

    @staticmethod
    def get_permission_catalogue(is_super_admin: bool) -> dict:
        return {"modules": get_catalogue_for_user(is_super_admin)}

    @classmethod
    def create(cls, data: dict, caller=None) -> Role:
        existing = Role.query.filter(
            Role.company_id == caller.company_id,
            db.func.lower(Role.name) == data["name"].lower(),
        ).first()
        if existing:
            raise ConflictException(
                "A role with this name already exists in your company.",
                errors={"name": "Duplicate role name."},
                code="DUPLICATE_ROLE",
            )

        role = Role(
            company_id=caller.company_id,
            name=data["name"],
            code=slugify_code(data["name"], fallback="CUSTOM_ROLE"),
            description=clean_str(data.get("description")),
            is_system=False,
            is_active=bool(data.get("is_active", True)),
            created_by=caller.id,
        )
        db.session.add(role)
        db.session.flush()

        for perm_code in sorted(set(data["permissions"])):
            db.session.add(RolePermission(role_id=role.id, permission_code=perm_code))

        db.session.commit()
        return role

    @staticmethod
    def ensure_mutable(role: Role, action: str = "edited by company users") -> None:
        if role.is_system:
            raise ForbiddenException(
                f"System roles cannot be {action}.",
                code="SYSTEM_ROLE_IMMUTABLE",
            )

    @classmethod
    def update(cls, instance: Role, data: dict, caller=None) -> Role:
        cls.ensure_mutable(instance, action="edited by company users")

        if "name" in data:
            dup = Role.query.filter(
                Role.company_id == caller.company_id,
                db.func.lower(Role.name) == data["name"].lower(),
                Role.id != instance.id,
            ).first()
            if dup:
                raise ValidationException(
                    "Validation failed.",
                    errors={"name": "Another role already uses this name."},
                    code="VALIDATION_ERROR",
                )
            instance.name = data["name"]
            instance.code = slugify_code(data["name"], fallback="CUSTOM_ROLE")

        if "description" in data:
            instance.description = clean_str(data["description"])
        if "is_active" in data:
            instance.is_active = data["is_active"]
        if "permissions" in data:
            RolePermission.query.filter_by(role_id=instance.id).delete()
            for perm_code in sorted(set(data["permissions"])):
                db.session.add(RolePermission(role_id=instance.id, permission_code=perm_code))

        db.session.commit()
        return instance

    @classmethod
    def toggle_status(cls, instance: Role, is_active=None, caller=None) -> tuple[Role, str]:
        if instance.is_system:
            raise ForbiddenException(
                "System roles cannot be deactivated.",
                code="SYSTEM_ROLE_IMMUTABLE",
            )
        return super().toggle_status(instance, is_active=is_active, caller=caller)
