"""Business logic for company users, reporting managers, and user-outlet mappings."""

from app.core.crud import BaseCRUDService
from app.core.database import db
from app.core.exceptions import (
    APIException,
    ConflictException,
    ValidationException,
)
from app.core.utils import clean_str, parse_int_list
from app.outlets.models import Outlet, UserOutlet
from app.roles.models import Role
from app.users.models import User


def validate_manager_assignment(
    company_id: int,
    manager_id_raw,
    target_user_id: int | None = None,
) -> int | None:
    if manager_id_raw in (None, ""):
        return None
    try:
        manager_id = int(manager_id_raw)
    except (TypeError, ValueError) as exc:
        raise ValidationException(
            "manager_id must be a valid integer.",
            errors={"manager_id": "manager_id must be a valid integer."},
            code="INVALID_MANAGER",
        ) from exc

    if target_user_id is not None and manager_id == target_user_id:
        msg = "A user cannot be assigned as their own reporting manager."
        raise ValidationException(msg, errors={"manager_id": msg}, code="INVALID_MANAGER")

    manager = db.session.get(User, manager_id)
    if not manager:
        msg = "Selected reporting manager does not exist."
        raise ValidationException(msg, errors={"manager_id": msg}, code="INVALID_MANAGER")
    if manager.company_id != company_id:
        msg = "Reporting manager must belong to the same company."
        raise APIException(msg, status_code=403, errors={"manager_id": msg}, code="INVALID_MANAGER")
    if not manager.is_active:
        msg = "Selected reporting manager is inactive."
        raise ValidationException(msg, errors={"manager_id": msg}, code="INVALID_MANAGER")
    return manager.id


def validate_company_outlets(company_id: int, raw_outlet_ids) -> list[int]:
    outlet_ids, parse_err = parse_int_list(raw_outlet_ids, field_name="outlet_ids")
    if parse_err:
        raise ValidationException(
            parse_err,
            errors={"outlet_ids": parse_err},
            code="INVALID_OUTLET_MAPPING",
        )
    if not outlet_ids:
        return []

    outlets = Outlet.query.filter(Outlet.id.in_(outlet_ids)).all()
    if len(outlets) != len(outlet_ids):
        msg = "One or more selected outlets do not exist."
        raise ValidationException(msg, errors={"outlet_ids": msg}, code="INVALID_OUTLET_MAPPING")

    for outlet in outlets:
        if outlet.company_id != company_id:
            msg = "Cross-company outlet mapping is forbidden."
            raise APIException(
                msg,
                status_code=403,
                errors={"outlet_ids": msg},
                code="INVALID_OUTLET_MAPPING",
            )
    return outlet_ids


class UserService(BaseCRUDService):
    model = User
    resource_name = "User"
    tenant_scoped = True
    search_fields = (User.name, User.email, User.phone)
    status_field = "is_active"
    sort_map = {
        "name": User.name,
        "email": User.email,
        "phone": User.phone,
        "role": User.role_id,
        "role_id": User.role_id,
        "manager": User.manager_id,
        "manager_id": User.manager_id,
        "status": User.is_active,
        "is_active": User.is_active,
        "created_at": User.created_at,
    }
    default_order = [User.created_at.desc(), User.id.desc()]

    @classmethod
    def serialize_item(cls, item: User) -> dict:
        return item.to_dict(include_outlets=True)

    @classmethod
    def apply_filters(cls, query, params, caller=None):
        query = super().apply_filters(query, params, caller=caller)
        role_id_raw = params.get("role_id") if params is not None else None
        if role_id_raw not in (None, ""):
            try:
                role_id = int(role_id_raw)
            except (TypeError, ValueError) as exc:
                raise ValidationException(
                    "Invalid role_id filter.", code="VALIDATION_ERROR"
                ) from exc
            query = query.filter(User.role_id == role_id)
        return query

    @classmethod
    def list_eligible_managers(cls, caller: User, exclude_user_id=None) -> dict:
        query = User.query.filter_by(company_id=caller.company_id, is_active=True)
        if exclude_user_id not in (None, ""):
            try:
                query = query.filter(User.id != int(exclude_user_id))
            except (TypeError, ValueError):
                pass
        managers = query.order_by(User.name.asc()).all()
        return {
            "items": [
                {
                    "id": m.id,
                    "name": m.name,
                    "email": m.email,
                    "role_name": m.role.name if m.role else None,
                }
                for m in managers
            ]
        }

    @classmethod
    def create(cls, data: dict, caller=None) -> User:
        email = data["email"].lower()

        role = db.session.get(Role, data["role_id"])
        if not role or role.company_id != caller.company_id or role.code == "SUPER_ADMIN":
            raise ValidationException(
                "Validation failed.",
                errors={"role_id": "Selected role is invalid for your company."},
                code="VALIDATION_ERROR",
            )
        if not role.is_active:
            raise ValidationException(
                "Validation failed.",
                errors={"role_id": "Selected role is inactive."},
                code="VALIDATION_ERROR",
            )

        if User.query.filter(db.func.lower(User.email) == email).first():
            raise ConflictException(
                "A user with this email already exists.",
                errors={"email": "Duplicate email address."},
                code="DUPLICATE_EMAIL",
            )

        manager_id = validate_manager_assignment(caller.company_id, data.get("manager_id"))

        outlet_ids = []
        if data.get("outlet_ids") is not None:
            outlet_ids = validate_company_outlets(caller.company_id, data["outlet_ids"])

        new_user = User(
            company_id=caller.company_id,
            role_id=role.id,
            manager_id=manager_id,
            name=data["name"],
            email=email,
            phone=clean_str(data.get("phone")),
            is_active=bool(data.get("is_active", True)),
            created_by=caller.id,
        )
        new_user.set_password(data["password"])
        db.session.add(new_user)
        db.session.flush()

        for oid in outlet_ids:
            db.session.add(UserOutlet(user_id=new_user.id, outlet_id=oid, created_by=caller.id))

        db.session.commit()
        return new_user

    @classmethod
    def update(cls, instance: User, data: dict, caller=None) -> User:
        errors = {}

        if "name" in data:
            instance.name = data["name"]

        if "email" in data:
            email = data["email"].lower()
            dup = User.query.filter(
                db.func.lower(User.email) == email,
                User.id != instance.id,
            ).first()
            if dup:
                errors["email"] = "Email is already in use by another user."
            else:
                instance.email = email

        if "phone" in data:
            instance.phone = clean_str(data["phone"])

        if data.get("password"):
            instance.set_password(data["password"])

        if "role_id" in data:
            role = db.session.get(Role, data["role_id"])
            if not role or role.company_id != caller.company_id or role.code == "SUPER_ADMIN":
                errors["role_id"] = "Selected role is invalid for your company."
            elif not role.is_active:
                errors["role_id"] = "Selected role is inactive."
            else:
                instance.role_id = role.id

        if "manager_id" in data:
            instance.manager_id = validate_manager_assignment(
                caller.company_id,
                data["manager_id"],
                target_user_id=instance.id,
            )

        if "outlet_ids" in data and data["outlet_ids"] is not None:
            outlet_ids = validate_company_outlets(caller.company_id, data["outlet_ids"])
            UserOutlet.query.filter_by(user_id=instance.id).delete()
            for oid in outlet_ids:
                db.session.add(UserOutlet(user_id=instance.id, outlet_id=oid, created_by=caller.id))

        if "is_active" in data:
            if instance.id == caller.id and not data["is_active"]:
                errors["is_active"] = "You cannot deactivate your own account."
            else:
                instance.is_active = data["is_active"]

        if errors:
            db.session.rollback()
            raise ValidationException("Validation failed.", errors=errors, code="VALIDATION_ERROR")

        db.session.commit()
        return instance

    @classmethod
    def toggle_status(cls, instance: User, is_active=None, caller=None) -> tuple[User, str]:
        new_status = is_active if is_active is not None else (not instance.is_active)
        if caller is not None and instance.id == caller.id and not new_status:
            raise ValidationException(
                "You cannot deactivate your own account.",
                code="SELF_DEACTIVATION_FORBIDDEN",
            )
        return super().toggle_status(instance, is_active=new_status, caller=caller)

    @classmethod
    def replace_outlets(cls, instance: User, raw_outlet_ids, caller: User) -> User:
        outlet_ids = validate_company_outlets(caller.company_id, raw_outlet_ids)
        UserOutlet.query.filter_by(user_id=instance.id).delete()
        for oid in outlet_ids:
            db.session.add(UserOutlet(user_id=instance.id, outlet_id=oid, created_by=caller.id))
        db.session.commit()
        return instance
