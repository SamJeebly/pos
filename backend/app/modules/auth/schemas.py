from marshmallow import ValidationError, fields, validates

from app.utils.schema import BaseSchema
from app.utils.validators import validate_email_value


class LoginSchema(BaseSchema):
    email = fields.String(required=True)
    password = fields.String(required=True)

    @validates('email')
    def check_email(self, value, **_kwargs):
        ok, msg = validate_email_value(value)
        if not ok:
            raise ValidationError(msg)

    @validates('password')
    def check_password(self, value, **_kwargs):
        if not value:
            raise ValidationError('Password is required.')


class RegisterSchema(BaseSchema):
    company_name = fields.String(required=True)
    company_code = fields.String(required=False, allow_none=True, load_default=None)
    name = fields.String(required=True)
    email = fields.String(required=True)
    phone = fields.String(required=False, allow_none=True, load_default=None)
    address = fields.String(required=False, allow_none=True, load_default=None)
    password = fields.String(required=True)

    @validates('company_name')
    def check_company_name(self, value, **_kwargs):
        if not value:
            raise ValidationError('Company name is required.')

    @validates('name')
    def check_name(self, value, **_kwargs):
        if not value:
            raise ValidationError('Full name is required.')

    @validates('email')
    def check_email(self, value, **_kwargs):
        ok, msg = validate_email_value(value)
        if not ok:
            raise ValidationError(msg)

    @validates('password')
    def check_password(self, value, **_kwargs):
        if not value or len(value) < 6:
            raise ValidationError('Password must be at least 6 characters long.')


class ProfileUpdateSchema(BaseSchema):
    name = fields.String(required=False)
    phone = fields.String(required=False, allow_none=True)

    @validates('name')
    def check_name(self, value, **_kwargs):
        if not value:
            raise ValidationError('Name cannot be empty.')


class ChangePasswordSchema(BaseSchema):
    current_password = fields.String(required=True)
    new_password = fields.String(required=True)

    @validates('current_password')
    def check_current(self, value, **_kwargs):
        if not value:
            raise ValidationError('Current password is required.')

    @validates('new_password')
    def check_new(self, value, **_kwargs):
        if not value or len(value) < 6:
            raise ValidationError('Password must be at least 6 characters long.')
