"""HTTP Resource handler for dashboard summary metrics."""

from flask import g

from app.core.resources import BaseResource
from app.core.security import require_auth
from app.dashboard.services import DashboardService


class DashboardSummaryResource(BaseResource):
    decorators = [require_auth]

    def get(self):
        return self.ok(data=DashboardService.get_summary(g.current_user))
