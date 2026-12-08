from marshmallow import ValidationError, fields, validates

from app.modules.riders.models import Rider
from app.utils.schema import BaseSchema
from app.utils.validators import validate_email_value


class RiderCreateSchema(BaseSchema):
    name = fields.String(required=True)
    phone = fields.String(required=True)
    email = fields.String(required=False, allow_none=True, load_default=None)
    vehicle_type = fields.String(required=False, allow_none=True, load_default=None)
    vehicle_number = fields.String(required=False, allow_none=True, load_default=None)
    category = fields.String(required=True)
    outlet_ids = fields.List(fields.Integer(), required=False, allow_none=True, load_default=[])
    is_active = fields.Boolean(required=False, load_default=True)

    @validates('name')
    def check_name(self, value, **_kwargs):
        if not value:
            raise ValidationError('Rider name is required.')

    @validates('phone')
    def check_phone(self, value, **_kwargs):
        if not value:
            raise ValidationError('Rider phone is required.')

    @validates('email')
    def check_email(self, value, **_kwargs):
        if value:
            ok, msg = validate_email_value(value)
            if not ok:
                raise ValidationError(msg)

    @validates('category')
    def check_category(self, value, **_kwargs):
        if not value or value.upper() not in Rider.VALID_CATEGORIES:
            raise ValidationError('Category must be either OPEN or OUTLET_LINKED.')


class RiderUpdateSchema(BaseSchema):
    name = fields.String(required=False)
    phone = fields.String(required=False)
    email = fields.String(required=False, allow_none=True)
    vehicle_type = fields.String(required=False, allow_none=True)
    vehicle_number = fields.String(required=False, allow_none=True)
    category = fields.String(required=False)
    outlet_ids = fields.List(fields.Integer(), required=False, allow_none=True)
    is_active = fields.Boolean(required=False)

    @validates('name')
    def check_name(self, value, **_kwargs):
        if not value:
            raise ValidationError('Rider name cannot be empty.')

    @validates('phone')
    def check_phone(self, value, **_kwargs):
        if not value:
            raise ValidationError('Rider phone cannot be empty.')

    @validates('email')
    def check_email(self, value, **_kwargs):
        if value:
            ok, msg = validate_email_value(value)
            if not ok:
                raise ValidationError(msg)

    @validates('category')
    def check_category(self, value, **_kwargs):
        if not value or value.upper() not in Rider.VALID_CATEGORIES:
            raise ValidationError('Category must be either OPEN or OUTLET_LINKED.')


class RiderOutletsSchema(BaseSchema):
    outlet_ids = fields.List(fields.Integer(), required=True)
