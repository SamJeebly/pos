from flask import Blueprint

from app.core.resources import register_resource
from app.dashboard.resources import DashboardSummaryResource

dashboard_bp = Blueprint("dashboard", __name__, url_prefix="/api/dashboard")

register_resource(dashboard_bp, DashboardSummaryResource, "/summary", "dashboard_summary")
