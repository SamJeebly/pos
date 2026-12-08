"""Base Marshmallow Schema utilities for consistent request validation and serialization."""

from marshmallow import EXCLUDE, Schema, ValidationError, fields, pre_load


class BaseSchema(Schema):
    class Meta:
        unknown = EXCLUDE

    @pre_load
    def strip_strings(self, data, **_kwargs):
        if not isinstance(data, dict):
            return data
        cleaned = {}
        for k, v in data.items():
            if isinstance(v, str):
                cleaned[k] = v.strip()
            else:
                cleaned[k] = v
        return cleaned


class StatusToggleSchema(BaseSchema):
    is_active = fields.Boolean(required=False, allow_none=True)


def format_validation_errors(err: ValidationError) -> dict:
    """Flatten Marshmallow ValidationError messages into {field: message} dict."""
    formatted = {}
    messages = err.messages if isinstance(err.messages, dict) else {'_schema': [str(err)]}
    for field_name, val in messages.items():
        if isinstance(val, list) and val:
            formatted[field_name] = str(val[0])
        elif isinstance(val, dict):
            first_nested = next(iter(val.values()), 'Invalid value.')
            formatted[field_name] = str(first_nested[0] if isinstance(first_nested, list) else first_nested)
        else:
            formatted[field_name] = str(val)
    return formatted
