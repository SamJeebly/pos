from marshmallow import ValidationError, fields, validates

from app.core.permissions import COMPANY_PERMISSION_CODES
from app.core.schemas import BaseSchema


class RoleCreateSchema(BaseSchema):
    name = fields.String(required=True)
    description = fields.String(required=False, allow_none=True, load_default=None)
    permissions = fields.List(fields.String(), required=True)
    is_active = fields.Boolean(required=False, load_default=True)

    @validates("name")
    def check_name(self, value, **_kwargs):
        if not value:
            raise ValidationError("Role name is required.")

    @validates("permissions")
    def check_permissions(self, value, **_kwargs):
        if not value:
            raise ValidationError("At least one permission must be selected.")
        invalid = [p for p in value if p not in COMPANY_PERMISSION_CODES]
        if invalid:
            raise ValidationError(
                f"Unsupported or restricted permissions: {', '.join(map(str, invalid))}."
            )


class RoleUpdateSchema(BaseSchema):
    name = fields.String(required=False)
    description = fields.String(required=False, allow_none=True)
    permissions = fields.List(fields.String(), required=False)
    is_active = fields.Boolean(required=False)

    @validates("name")
    def check_name(self, value, **_kwargs):
        if not value:
            raise ValidationError("Role name cannot be empty.")

    @validates("permissions")
    def check_permissions(self, value, **_kwargs):
        if not value:
            raise ValidationError("At least one permission must be selected.")
        invalid = [p for p in value if p not in COMPANY_PERMISSION_CODES]
        if invalid:
            raise ValidationError(
                f"Unsupported or restricted permissions: {', '.join(map(str, invalid))}."
            )
