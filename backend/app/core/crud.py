"""Reusable generic CRUD service layer for SQLAlchemy domain models."""

from sqlalchemy import or_

from app.core.database import db
from app.core.exceptions import ResourceNotFoundException
from app.core.responses import apply_sorting, paginate_query
from app.core.utils import clean_str, parse_status_filter


class BaseCRUDService:
    """
    Reusable Create / Read / Update / Delete + Status-Toggle service base class.

    Domain services (CompanyService, RoleService, UserService, OutletService,
    RiderService, and future OrderService/VehicleService/PaymentService) inherit
    this class to reuse tenant scoping, filtering, sorting, pagination, lookups,
    and transaction handling without duplicating boilerplate.
    """

    model = None
    resource_name: str = "Resource"
    tenant_scoped: bool = False
    sort_map: dict = {}
    default_order: list = []
    default_per_page: int = 10
    search_fields: tuple = ()
    status_field: str | None = "is_active"

    @classmethod
    def get_base_query(cls, caller=None, object_ids=None):
        query = cls.model.query
        if cls.tenant_scoped and caller is not None:
            query = query.filter_by(company_id=caller.company_id)
        if object_ids is not None:
            if not object_ids:
                return query.filter(False)
            query = query.filter(cls.model.id.in_(object_ids))
        return query

    @classmethod
    def apply_filters(cls, query, params, caller=None):
        search = clean_str(params.get("search")) if params is not None else None
        if search and cls.search_fields:
            pattern = f"%{search}%"
            query = query.filter(or_(*(field.ilike(pattern) for field in cls.search_fields)))

        if cls.status_field and cls.model is not None and params is not None:
            status_filter = parse_status_filter(params.get("status"))
            if status_filter is not None:
                status_col = getattr(cls.model, cls.status_field)
                query = query.filter(status_col.is_(status_filter))

        return query

    @classmethod
    def serialize_item(cls, item) -> dict:
        return item.to_dict()

    @classmethod
    def list_paginated(cls, params, caller=None, serializer=None) -> dict:
        query = cls.get_base_query(caller=caller)
        query = cls.apply_filters(query, params, caller=caller)
        query = apply_sorting(query, cls.sort_map, cls.default_order, params=params)
        item_serializer = serializer or cls.serialize_item
        return paginate_query(
            query,
            item_serializer,
            default_per_page=cls.default_per_page,
            params=params,
        )

    @classmethod
    def get_by_id(cls, object_id):
        return db.session.get(cls.model, object_id)

    @classmethod
    def check_access(cls, instance, caller=None) -> None:
        if not instance:
            raise ResourceNotFoundException(f"{cls.resource_name} not found.", code="NOT_FOUND")
        if cls.tenant_scoped and caller is not None and instance.company_id != caller.company_id:
            raise ResourceNotFoundException(f"{cls.resource_name} not found.", code="NOT_FOUND")

    @classmethod
    def get_or_404(cls, object_id, caller=None):
        instance = cls.get_by_id(object_id)
        cls.check_access(instance, caller=caller)
        return instance

    @classmethod
    def create(cls, data: dict, caller=None):
        instance = cls.model(**data)
        db.session.add(instance)
        db.session.commit()
        return instance

    @classmethod
    def update(cls, instance, data: dict, caller=None):
        for field, value in data.items():
            if hasattr(instance, field):
                setattr(instance, field, value)
        db.session.commit()
        return instance

    @classmethod
    def delete(cls, instance, caller=None) -> None:
        db.session.delete(instance)
        db.session.commit()

    @classmethod
    def toggle_status(cls, instance, is_active=None, caller=None) -> tuple[object, str]:
        new_status = is_active if is_active is not None else (not instance.is_active)
        instance.is_active = new_status
        db.session.commit()
        state = "activated" if instance.is_active else "deactivated"
        return instance, state
