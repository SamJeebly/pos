from flask import Blueprint

from app.modules.dashboard.resources import DashboardSummaryResource
from app.utils.resource import register_resource

dashboard_bp = Blueprint('dashboard', __name__, url_prefix='/api/dashboard')

register_resource(dashboard_bp, DashboardSummaryResource, '/summary', 'dashboard_summary')
