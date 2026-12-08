"""Base class-based REST Resource utilities (Flask MethodView + Marshmallow + SQLAlchemy)."""

from flask import request
from flask.views import MethodView
from marshmallow import ValidationError

from app.utils.exceptions import ValidationException
from app.utils.responses import apply_sorting, error_response, paginate_query, success_response
from app.utils.schema import format_validation_errors


class BaseResource(MethodView):
    """Base REST Resource with standardized JSON payload parsing, Marshmallow validation, and responses."""

    def get_json(self) -> dict:
        return request.get_json(silent=True) or {}

    def load_schema(self, schema_cls, data=None, partial=False) -> dict:
        payload = self.get_json() if data is None else data
        try:
            return schema_cls().load(payload, partial=partial)
        except ValidationError as exc:
            raise ValidationException(
                'Validation failed.',
                errors=format_validation_errors(exc),
                code='VALIDATION_ERROR',
            )

    def ok(self, data=None, message='Success', status_code=200, meta=None):
        return success_response(data=data, message=message, status_code=status_code, meta=meta)

    def created(self, data=None, message='Created successfully.'):
        return success_response(data=data, message=message, status_code=201)

    def fail(self, message='Bad Request', status_code=400, errors=None, code=None):
        return error_response(message=message, status_code=status_code, errors=errors, code=code)


class ModelResource(BaseResource):
    """
    Reusable SQLAlchemy ModelResource providing declarative sorting, pagination,
    and serialization hooks inspired by enterprise Flask POS architecture.
    """

    model = None
    sort_map: dict = {}
    default_order: list = []
    default_per_page: int = 10

    def get_base_query(self):
        return self.model.query

    def apply_filters(self, query):
        return query

    def serialize_item(self, item):
        return item.to_dict()

    def paginated_list(self, query=None):
        q = self.get_base_query() if query is None else query
        q = self.apply_filters(q)
        q = apply_sorting(q, self.sort_map, self.default_order)
        return paginate_query(q, self.serialize_item, default_per_page=self.default_per_page)


def register_resource(blueprint, resource_cls, rule: str, endpoint: str = None, methods=None):
    """Register a BaseResource/ModelResource class on a Flask Blueprint."""
    ep = endpoint or resource_cls.__name__.lower()
    view_func = resource_cls.as_view(ep)
    if methods:
        blueprint.add_url_rule(rule, view_func=view_func, methods=methods)
    else:
        blueprint.add_url_rule(rule, view_func=view_func)
