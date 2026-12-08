"""Thin class-based HTTP Resource utilities (Flask MethodView + Marshmallow)."""

from flask import request
from flask.views import MethodView
from marshmallow import ValidationError

from app.core.exceptions import ValidationException
from app.core.responses import error_response, success_response
from app.core.schemas import format_validation_errors


class BaseResource(MethodView):
    """Base HTTP Resource with standardized JSON parsing, schema validation, and responses."""

    service = None

    def get_json(self) -> dict:
        return request.get_json(silent=True) or {}

    def load_schema(self, schema_cls, data=None, partial: bool = False) -> dict:
        payload = self.get_json() if data is None else data
        try:
            return schema_cls().load(payload, partial=partial)
        except ValidationError as exc:
            raise ValidationException(
                "Validation failed.",
                errors=format_validation_errors(exc),
                code="VALIDATION_ERROR",
            ) from exc

    def ok(self, data=None, message: str = "Success", status_code: int = 200, meta=None):
        return success_response(
            data=data,
            message=message,
            status_code=status_code,
            meta=meta,
        )

    def created(self, data=None, message: str = "Created successfully."):
        return success_response(data=data, message=message, status_code=201)

    def fail(
        self,
        message: str = "Bad Request",
        status_code: int = 400,
        errors=None,
        code: str | None = None,
    ):
        return error_response(
            message=message,
            status_code=status_code,
            errors=errors,
            code=code,
        )


class ModelResource(BaseResource):
    """HTTP Resource bound to a BaseCRUDService for declarative list/detail/status handling."""

    service = None

    def paginated_list(self, caller=None, serializer=None) -> dict:
        return self.service.list_paginated(
            request.args,
            caller=caller,
            serializer=serializer,
        )


def register_resource(
    blueprint,
    resource_cls,
    rule: str,
    endpoint: str | None = None,
    methods=None,
):
    """Register a BaseResource/ModelResource class on a Flask Blueprint."""
    ep = endpoint or resource_cls.__name__.lower()
    view_func = resource_cls.as_view(ep)
    if methods:
        blueprint.add_url_rule(rule, view_func=view_func, methods=methods)
    else:
        blueprint.add_url_rule(rule, view_func=view_func)
