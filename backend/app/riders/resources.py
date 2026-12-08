"""HTTP Resource handlers for rider management and outlet mapping endpoints."""

from flask import g

from app.core.resources import BaseResource, ModelResource
from app.core.schemas import StatusToggleSchema
from app.core.security import (
    assert_same_company_payload,
    require_company_user,
    require_permission,
)
from app.riders.schemas import RiderCreateSchema, RiderOutletsSchema, RiderUpdateSchema
from app.riders.services import RiderService


class RiderListResource(ModelResource):
    service = RiderService

    @require_company_user
    @require_permission("rider.view")
    def get(self):
        return self.ok(data=self.paginated_list(caller=g.current_user))

    @require_company_user
    @require_permission("rider.create")
    def post(self):
        caller = g.current_user
        raw = self.get_json()
        assert_same_company_payload(raw, caller)
        data = self.load_schema(RiderCreateSchema, data=raw)
        rider = self.service.create(data, caller=caller)
        return self.created(data=rider.to_dict(), message="Rider created successfully.")


class RiderDetailResource(BaseResource):
    service = RiderService

    @require_company_user
    @require_permission("rider.view")
    def get(self, rider_id):
        rider = self.service.get_or_404(rider_id, caller=g.current_user)
        return self.ok(data=rider.to_dict())

    @require_company_user
    @require_permission("rider.update")
    def patch(self, rider_id):
        caller = g.current_user
        rider = self.service.get_or_404(rider_id, caller=caller)
        raw = self.get_json()
        assert_same_company_payload(raw, caller)
        data = self.load_schema(RiderUpdateSchema, data=raw, partial=True)
        updated = self.service.update(rider, data, caller=caller)
        return self.ok(data=updated.to_dict(), message="Rider updated successfully.")


class RiderStatusResource(BaseResource):
    service = RiderService

    @require_company_user
    @require_permission("rider.toggle_status")
    def patch(self, rider_id):
        caller = g.current_user
        rider = self.service.get_or_404(rider_id, caller=caller)
        data = self.load_schema(StatusToggleSchema, partial=True)
        updated, state = self.service.toggle_status(
            rider,
            is_active=data.get("is_active"),
            caller=caller,
        )
        return self.ok(data=updated.to_dict(), message=f"Rider {state} successfully.")


class RiderOutletsResource(BaseResource):
    service = RiderService

    @require_company_user
    @require_permission("rider.assign_outlet", "rider.update")
    def put(self, rider_id):
        caller = g.current_user
        rider = self.service.get_or_404(rider_id, caller=caller)
        self.service.ensure_outlet_linked(rider)
        data = self.load_schema(RiderOutletsSchema)
        updated = self.service.replace_outlets(rider, data["outlet_ids"], caller=caller)
        return self.ok(
            data=updated.to_dict(),
            message="Rider outlet mappings updated successfully.",
        )
