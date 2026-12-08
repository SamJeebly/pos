from flask import Blueprint

from app.core.resources import register_resource
from app.riders.resources import (
    RiderDetailResource,
    RiderListResource,
    RiderOutletsResource,
    RiderStatusResource,
)

riders_bp = Blueprint("riders", __name__, url_prefix="/api/riders")

register_resource(riders_bp, RiderListResource, "", "riders_list")
register_resource(riders_bp, RiderDetailResource, "/<int:rider_id>", "riders_detail")
register_resource(riders_bp, RiderStatusResource, "/<int:rider_id>/status", "riders_status")
register_resource(riders_bp, RiderOutletsResource, "/<int:rider_id>/outlets", "riders_outlets")
