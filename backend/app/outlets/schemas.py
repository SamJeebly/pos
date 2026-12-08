from marshmallow import ValidationError, fields, pre_load, validates

from app.core.schemas import BaseSchema


class OutletCreateSchema(BaseSchema):
    name = fields.String(required=True)
    code = fields.String(required=False, allow_none=True, load_default=None)
    address = fields.String(required=False, allow_none=True, load_default=None)
    city = fields.String(required=False, allow_none=True, load_default=None)
    phone = fields.String(required=False, allow_none=True, load_default=None)
    is_active = fields.Boolean(required=False, load_default=True)
    manager_ids = fields.List(fields.Integer(), required=False, allow_none=True, load_default=None)

    @validates("name")
    def check_name(self, value, **_kwargs):
        if not value:
            raise ValidationError("Outlet name is required.")


class OutletUpdateSchema(BaseSchema):
    name = fields.String(required=False)
    code = fields.String(required=False, allow_none=True)
    address = fields.String(required=False, allow_none=True)
    city = fields.String(required=False, allow_none=True)
    phone = fields.String(required=False, allow_none=True)
    is_active = fields.Boolean(required=False)
    manager_ids = fields.List(fields.Integer(), required=False, allow_none=True)

    @validates("name")
    def check_name(self, value, **_kwargs):
        if not value:
            raise ValidationError("Outlet name cannot be empty.")


class OutletManagersSchema(BaseSchema):
    manager_ids = fields.List(fields.Integer(), required=False, load_default=[])

    @pre_load
    def accept_user_ids_alias(self, data, **_kwargs):
        if isinstance(data, dict) and "manager_ids" not in data and "user_ids" in data:
            merged = dict(data)
            merged["manager_ids"] = data["user_ids"]
            return merged
        return data
