"""Business logic for OPEN and OUTLET_LINKED riders and outlet-scope isolation."""

from sqlalchemy import or_

from app.core.crud import BaseCRUDService
from app.core.database import db
from app.core.exceptions import (
    APIException,
    ForbiddenException,
    ResourceNotFoundException,
    ValidationException,
)
from app.core.security import get_allowed_outlet_ids
from app.core.utils import clean_str, parse_int_list
from app.outlets.models import Outlet
from app.riders.models import Rider, RiderOutlet
from app.users.models import User


def validate_rider_outlets(
    company_id: int,
    caller: User,
    raw_outlet_ids,
    required: bool,
) -> list[int]:
    outlet_ids, parse_err = parse_int_list(raw_outlet_ids, field_name="outlet_ids")
    if parse_err:
        raise ValidationException(
            parse_err,
            errors={"outlet_ids": parse_err},
            code="INVALID_OUTLET_MAPPING",
        )

    if required and len(outlet_ids) == 0:
        msg = "OUTLET_LINKED riders require at least one mapped outlet."
        raise ValidationException(msg, errors={"outlet_ids": msg}, code="INVALID_OUTLET_MAPPING")

    if not outlet_ids:
        return []

    outlets = Outlet.query.filter(Outlet.id.in_(outlet_ids)).all()
    if len(outlets) != len(outlet_ids):
        msg = "One or more selected outlets do not exist."
        raise ValidationException(msg, errors={"outlet_ids": msg}, code="INVALID_OUTLET_MAPPING")

    allowed_ids = get_allowed_outlet_ids(caller)
    for outlet in outlets:
        if outlet.company_id != company_id:
            msg = "Cross-company rider-outlet mapping is forbidden."
            raise APIException(
                msg,
                status_code=403,
                errors={"outlet_ids": msg},
                code="INVALID_OUTLET_MAPPING",
            )
        if allowed_ids is not None and outlet.id not in allowed_ids:
            msg = "You can only map riders to outlets assigned to you."
            raise APIException(
                msg,
                status_code=403,
                errors={"outlet_ids": msg},
                code="INVALID_OUTLET_MAPPING",
            )

    return outlet_ids


class RiderService(BaseCRUDService):
    model = Rider
    resource_name = "Rider"
    tenant_scoped = True
    search_fields = (Rider.name, Rider.phone, Rider.email, Rider.vehicle_number)
    status_field = "is_active"
    sort_map = {
        "name": Rider.name,
        "phone": Rider.phone,
        "vehicle_type": Rider.vehicle_type,
        "vehicle_number": Rider.vehicle_number,
        "category": Rider.category,
        "status": Rider.is_active,
        "is_active": Rider.is_active,
        "created_at": Rider.created_at,
    }
    default_order = [Rider.created_at.desc(), Rider.id.desc()]

    @classmethod
    def get_base_query(cls, caller=None, object_ids=None):
        query = super().get_base_query(caller=caller, object_ids=object_ids)
        if caller is not None:
            allowed_ids = get_allowed_outlet_ids(caller)
            if allowed_ids is not None:
                if allowed_ids:
                    query = (
                        query.outerjoin(RiderOutlet, RiderOutlet.rider_id == Rider.id)
                        .filter(
                            or_(
                                Rider.category == Rider.CATEGORY_OPEN,
                                RiderOutlet.outlet_id.in_(allowed_ids),
                            )
                        )
                        .distinct()
                    )
                else:
                    query = query.filter(Rider.category == Rider.CATEGORY_OPEN)
        return query

    @classmethod
    def check_access(cls, instance: Rider | None, caller=None) -> None:
        super().check_access(instance, caller=caller)
        if caller is not None:
            allowed_ids = get_allowed_outlet_ids(caller)
            if allowed_ids is not None and instance.category == Rider.CATEGORY_OUTLET_LINKED:
                if not any(oid in allowed_ids for oid in instance.outlet_ids):
                    raise ForbiddenException(
                        "Access denied. This rider is not mapped to any of your assigned outlets.",
                        code="OUTLET_SCOPE_DENIED",
                    )

    @classmethod
    def apply_filters(cls, query, params, caller=None):
        query = super().apply_filters(query, params, caller=caller)
        if params is None:
            return query

        category = clean_str(params.get("category"))
        if category:
            if category.upper() not in Rider.VALID_CATEGORIES:
                raise ValidationException(
                    "Invalid category filter. Use OPEN or OUTLET_LINKED.",
                    code="VALIDATION_ERROR",
                )
            query = query.filter(Rider.category == category.upper())

        outlet_id_raw = params.get("outlet_id")
        if outlet_id_raw not in (None, ""):
            try:
                oid = int(outlet_id_raw)
            except (TypeError, ValueError) as exc:
                raise ValidationException(
                    "Invalid outlet_id filter.", code="VALIDATION_ERROR"
                ) from exc

            outlet = db.session.get(Outlet, oid)
            if not outlet or (caller is not None and outlet.company_id != caller.company_id):
                raise ResourceNotFoundException("Outlet not found.", code="NOT_FOUND")

            if caller is not None:
                allowed_ids = get_allowed_outlet_ids(caller)
                if allowed_ids is not None and oid not in allowed_ids:
                    raise ForbiddenException(
                        "Access denied to unassigned outlet.",
                        code="OUTLET_SCOPE_DENIED",
                    )

            query = query.filter(Rider.outlet_mappings.any(RiderOutlet.outlet_id == oid))

        return query

    @classmethod
    def create(cls, data: dict, caller=None) -> Rider:
        category = data["category"].upper()
        outlet_ids = []
        if category == Rider.CATEGORY_OUTLET_LINKED:
            outlet_ids = validate_rider_outlets(
                caller.company_id,
                caller,
                data.get("outlet_ids"),
                required=True,
            )

        rider = Rider(
            company_id=caller.company_id,
            name=data["name"],
            phone=data["phone"],
            email=data["email"].lower() if data.get("email") else None,
            vehicle_type=clean_str(data.get("vehicle_type")),
            vehicle_number=clean_str(data.get("vehicle_number")),
            category=category,
            is_active=bool(data.get("is_active", True)),
            created_by=caller.id,
        )
        db.session.add(rider)
        db.session.flush()

        for oid in outlet_ids:
            db.session.add(RiderOutlet(rider_id=rider.id, outlet_id=oid, created_by=caller.id))

        db.session.commit()
        return rider

    @classmethod
    def update(cls, instance: Rider, data: dict, caller=None) -> Rider:
        if "name" in data:
            instance.name = data["name"]
        if "phone" in data:
            instance.phone = data["phone"]
        if "email" in data:
            instance.email = data["email"].lower() if data["email"] else None
        if "vehicle_type" in data:
            instance.vehicle_type = clean_str(data["vehicle_type"])
        if "vehicle_number" in data:
            instance.vehicle_number = clean_str(data["vehicle_number"])
        if "is_active" in data:
            instance.is_active = data["is_active"]

        target_category = data["category"].upper() if "category" in data else instance.category
        if target_category == Rider.CATEGORY_OPEN:
            instance.category = Rider.CATEGORY_OPEN
            RiderOutlet.query.filter_by(rider_id=instance.id).delete()
        else:
            raw_outlet_ids = data["outlet_ids"] if "outlet_ids" in data else instance.outlet_ids
            outlet_ids = validate_rider_outlets(
                caller.company_id,
                caller,
                raw_outlet_ids,
                required=True,
            )
            instance.category = Rider.CATEGORY_OUTLET_LINKED
            RiderOutlet.query.filter_by(rider_id=instance.id).delete()
            for oid in outlet_ids:
                db.session.add(
                    RiderOutlet(rider_id=instance.id, outlet_id=oid, created_by=caller.id)
                )

        db.session.commit()
        return instance

    @classmethod
    def ensure_outlet_linked(cls, rider: Rider) -> None:
        if rider.category != Rider.CATEGORY_OUTLET_LINKED:
            raise ValidationException(
                "Outlet mappings apply only to OUTLET_LINKED riders. "
                "Change category to OUTLET_LINKED first.",
                code="RIDER_NOT_OUTLET_LINKED",
            )

    @classmethod
    def replace_outlets(cls, instance: Rider, raw_outlet_ids, caller: User) -> Rider:
        cls.ensure_outlet_linked(instance)
        outlet_ids = validate_rider_outlets(
            caller.company_id,
            caller,
            raw_outlet_ids,
            required=True,
        )
        RiderOutlet.query.filter_by(rider_id=instance.id).delete()
        for oid in outlet_ids:
            db.session.add(RiderOutlet(rider_id=instance.id, outlet_id=oid, created_by=caller.id))
        db.session.commit()
        return instance
