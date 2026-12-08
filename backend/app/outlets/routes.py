from flask import Blueprint

from app.core.resources import register_resource
from app.outlets.resources import (
    OutletDetailResource,
    OutletListResource,
    OutletManagersResource,
    OutletStatusResource,
)

outlets_bp = Blueprint("outlets", __name__, url_prefix="/api/outlets")

register_resource(outlets_bp, OutletListResource, "", "outlets_list")
register_resource(outlets_bp, OutletDetailResource, "/<int:outlet_id>", "outlets_detail")
register_resource(outlets_bp, OutletStatusResource, "/<int:outlet_id>/status", "outlets_status")
register_resource(
    outlets_bp,
    OutletManagersResource,
    "/<int:outlet_id>/managers",
    "outlets_managers",
)
