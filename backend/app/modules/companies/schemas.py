from marshmallow import ValidationError, fields, pre_load, validates

from app.utils.schema import BaseSchema
from app.utils.validators import validate_email_value


class CompanyCreateSchema(BaseSchema):
    name = fields.String(required=True)
    code = fields.String(required=False, allow_none=True, load_default=None)
    email = fields.String(required=False, allow_none=True, load_default=None)
    phone = fields.String(required=False, allow_none=True, load_default=None)
    address = fields.String(required=False, allow_none=True, load_default=None)
    is_active = fields.Boolean(required=False, load_default=True)
    admin_name = fields.String(required=True)
    admin_email = fields.String(required=True)
    admin_password = fields.String(required=True)
    admin_phone = fields.String(required=False, allow_none=True, load_default=None)

    @pre_load
    def flatten_nested_admin(self, data, **_kwargs):
        if isinstance(data, dict) and isinstance(data.get('admin'), dict):
            merged = dict(data)
            adm = data['admin']
            merged.setdefault('admin_name', adm.get('name'))
            merged.setdefault('admin_email', adm.get('email'))
            merged.setdefault('admin_password', adm.get('password'))
            merged.setdefault('admin_phone', adm.get('phone'))
            return merged
        return data

    @validates('name')
    def check_name(self, value, **_kwargs):
        if not value:
            raise ValidationError('Company name is required.')

    @validates('email')
    def check_company_email(self, value, **_kwargs):
        if value:
            ok, msg = validate_email_value(value)
            if not ok:
                raise ValidationError(msg)

    @validates('admin_name')
    def check_admin_name(self, value, **_kwargs):
        if not value:
            raise ValidationError('Initial Company Admin name is required.')

    @validates('admin_email')
    def check_admin_email(self, value, **_kwargs):
        ok, msg = validate_email_value(value)
        if not ok:
            raise ValidationError(msg)

    @validates('admin_password')
    def check_admin_password(self, value, **_kwargs):
        if not value or len(value) < 6:
            raise ValidationError('Password must be at least 6 characters long.')


class CompanyUpdateSchema(BaseSchema):
    name = fields.String(required=False)
    code = fields.String(required=False)
    email = fields.String(required=False, allow_none=True)
    phone = fields.String(required=False, allow_none=True)
    address = fields.String(required=False, allow_none=True)
    is_active = fields.Boolean(required=False)

    @validates('name')
    def check_name(self, value, **_kwargs):
        if not value:
            raise ValidationError('Company name cannot be empty.')

    @validates('code')
    def check_code(self, value, **_kwargs):
        if not value:
            raise ValidationError('Company code cannot be empty.')

    @validates('email')
    def check_email(self, value, **_kwargs):
        if value:
            ok, msg = validate_email_value(value)
            if not ok:
                raise ValidationError(msg)
