from marshmallow import ValidationError, fields, pre_load, validates

from app.utils.schema import BaseSchema
from app.utils.validators import validate_email_value


class UserCreateSchema(BaseSchema):
    name = fields.String(required=True)
    email = fields.String(required=True)
    phone = fields.String(required=False, allow_none=True, load_default=None)
    password = fields.String(required=True)
    role_id = fields.Integer(required=True)
    manager_id = fields.Integer(required=False, allow_none=True, load_default=None)
    outlet_ids = fields.List(fields.Integer(), required=False, allow_none=True, load_default=None)
    is_active = fields.Boolean(required=False, load_default=True)

    @pre_load
    def normalize_empty_ids(self, data, **_kwargs):
        if isinstance(data, dict):
            d = dict(data)
            if d.get('manager_id') == '':
                d['manager_id'] = None
            return d
        return data

    @validates('name')
    def check_name(self, value, **_kwargs):
        if not value:
            raise ValidationError('Name is required.')

    @validates('email')
    def check_email(self, value, **_kwargs):
        ok, msg = validate_email_value(value)
        if not ok:
            raise ValidationError(msg)

    @validates('password')
    def check_password(self, value, **_kwargs):
        if not value or len(value) < 6:
            raise ValidationError('Password must be at least 6 characters long.')


class UserUpdateSchema(BaseSchema):
    name = fields.String(required=False)
    email = fields.String(required=False)
    phone = fields.String(required=False, allow_none=True)
    password = fields.String(required=False, allow_none=True)
    role_id = fields.Integer(required=False)
    manager_id = fields.Integer(required=False, allow_none=True)
    outlet_ids = fields.List(fields.Integer(), required=False, allow_none=True)
    is_active = fields.Boolean(required=False)

    @pre_load
    def normalize_empty_ids(self, data, **_kwargs):
        if isinstance(data, dict):
            d = dict(data)
            if d.get('manager_id') == '':
                d['manager_id'] = None
            if d.get('password') == '':
                d['password'] = None
            return d
        return data

    @validates('name')
    def check_name(self, value, **_kwargs):
        if not value:
            raise ValidationError('Name cannot be empty.')

    @validates('email')
    def check_email(self, value, **_kwargs):
        ok, msg = validate_email_value(value)
        if not ok:
            raise ValidationError(msg)

    @validates('password')
    def check_password(self, value, **_kwargs):
        if value is not None and len(value) < 6:
            raise ValidationError('Password must be at least 6 characters long.')


class UserOutletsSchema(BaseSchema):
    outlet_ids = fields.List(fields.Integer(), required=False, load_default=[])
