"""Business logic for outlets, outlet-manager scope, and manager assignments."""

from app.core.crud import BaseCRUDService
from app.core.database import db
from app.core.exceptions import (
    APIException,
    ConflictException,
    ForbiddenException,
    ValidationException,
)
from app.core.security import get_allowed_outlet_ids
from app.core.utils import clean_str, parse_int_list, slugify_code
from app.outlets.models import Outlet, UserOutlet
from app.users.models import User


def validate_company_users(company_id: int, raw_user_ids) -> list[int]:
    user_ids, parse_err = parse_int_list(raw_user_ids, field_name="manager_ids")
    if parse_err:
        raise ValidationException(
            parse_err,
            errors={"manager_ids": parse_err},
            code="INVALID_OUTLET_MANAGER",
        )
    if not user_ids:
        return []

    users = User.query.filter(User.id.in_(user_ids)).all()
    if len(users) != len(user_ids):
        msg = "One or more selected users do not exist."
        raise ValidationException(msg, errors={"manager_ids": msg}, code="INVALID_OUTLET_MANAGER")

    for user in users:
        if user.company_id != company_id:
            msg = "Cross-company user-outlet mapping is forbidden."
            raise APIException(
                msg,
                status_code=403,
                errors={"manager_ids": msg},
                code="INVALID_OUTLET_MANAGER",
            )
    return user_ids


class OutletService(BaseCRUDService):
    model = Outlet
    resource_name = "Outlet"
    tenant_scoped = True
    search_fields = (Outlet.name, Outlet.code, Outlet.city, Outlet.address)
    status_field = "is_active"
    sort_map = {
        "name": Outlet.name,
        "code": Outlet.code,
        "city": Outlet.city,
        "phone": Outlet.phone,
        "status": Outlet.is_active,
        "is_active": Outlet.is_active,
        "created_at": Outlet.created_at,
    }
    default_order = [Outlet.created_at.desc(), Outlet.id.desc()]

    @classmethod
    def get_base_query(cls, caller=None, object_ids=None):
        query = super().get_base_query(caller=caller, object_ids=object_ids)
        if caller is not None:
            allowed_ids = get_allowed_outlet_ids(caller)
            if allowed_ids is not None:
                query = (
                    query.filter(Outlet.id.in_(allowed_ids)) if allowed_ids else query.filter(False)
                )
        return query

    @classmethod
    def check_access(cls, instance: Outlet | None, caller=None) -> None:
        super().check_access(instance, caller=caller)
        if caller is not None:
            allowed_ids = get_allowed_outlet_ids(caller)
            if allowed_ids is not None and instance.id not in allowed_ids:
                raise ForbiddenException(
                    "Access denied. You can only access outlets assigned to you.",
                    code="OUTLET_SCOPE_DENIED",
                )

    @classmethod
    def serialize_item(cls, item: Outlet) -> dict:
        return item.to_dict(include_managers=True)

    @classmethod
    def create(cls, data: dict, caller=None) -> Outlet:
        dup = Outlet.query.filter(
            Outlet.company_id == caller.company_id,
            db.func.lower(Outlet.name) == data["name"].lower(),
        ).first()
        if dup:
            raise ConflictException(
                "An outlet with this name already exists in your company.",
                errors={"name": "Duplicate outlet name."},
                code="DUPLICATE_OUTLET",
            )

        manager_ids = []
        if data.get("manager_ids") is not None:
            manager_ids = validate_company_users(caller.company_id, data["manager_ids"])

        code_val = clean_str(data.get("code"))
        outlet = Outlet(
            company_id=caller.company_id,
            name=data["name"],
            code=code_val.upper() if code_val else slugify_code(data["name"], fallback="OUTLET"),
            address=clean_str(data.get("address")),
            city=clean_str(data.get("city")),
            phone=clean_str(data.get("phone")),
            is_active=bool(data.get("is_active", True)),
            created_by=caller.id,
        )
        db.session.add(outlet)
        db.session.flush()

        for uid in manager_ids:
            db.session.add(UserOutlet(user_id=uid, outlet_id=outlet.id, created_by=caller.id))

        db.session.commit()
        return outlet

    @classmethod
    def update(cls, instance: Outlet, data: dict, caller=None) -> Outlet:
        if "name" in data:
            dup = Outlet.query.filter(
                Outlet.company_id == caller.company_id,
                db.func.lower(Outlet.name) == data["name"].lower(),
                Outlet.id != instance.id,
            ).first()
            if dup:
                raise ValidationException(
                    "Validation failed.",
                    errors={"name": "Another outlet already uses this name."},
                    code="VALIDATION_ERROR",
                )
            instance.name = data["name"]

        if "code" in data:
            code_val = clean_str(data["code"])
            instance.code = code_val.upper() if code_val else None
        if "address" in data:
            instance.address = clean_str(data["address"])
        if "city" in data:
            instance.city = clean_str(data["city"])
        if "phone" in data:
            instance.phone = clean_str(data["phone"])
        if "is_active" in data:
            instance.is_active = data["is_active"]

        if "manager_ids" in data and data["manager_ids"] is not None:
            if not caller.is_company_admin and "outlet.assign_manager" not in caller.permissions:
                raise ForbiddenException(
                    "Permission denied to assign outlet managers.",
                    code="PERMISSION_DENIED",
                )
            manager_ids = validate_company_users(caller.company_id, data["manager_ids"])
            UserOutlet.query.filter_by(outlet_id=instance.id).delete()
            for uid in manager_ids:
                db.session.add(UserOutlet(user_id=uid, outlet_id=instance.id, created_by=caller.id))

        db.session.commit()
        return instance

    @classmethod
    def replace_managers(cls, instance: Outlet, raw_manager_ids, caller: User) -> Outlet:
        manager_ids = validate_company_users(caller.company_id, raw_manager_ids)
        UserOutlet.query.filter_by(outlet_id=instance.id).delete()
        for uid in manager_ids:
            db.session.add(UserOutlet(user_id=uid, outlet_id=instance.id, created_by=caller.id))
        db.session.commit()
        return instance
