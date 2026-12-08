"""HTTP Resource handlers for outlet management and manager mapping endpoints."""

from flask import g

from app.core.resources import BaseResource, ModelResource
from app.core.schemas import StatusToggleSchema
from app.core.security import (
    assert_same_company_payload,
    require_company_user,
    require_permission,
)
from app.outlets.schemas import OutletCreateSchema, OutletManagersSchema, OutletUpdateSchema
from app.outlets.services import OutletService


class OutletListResource(ModelResource):
    service = OutletService

    @require_company_user
    @require_permission("outlet.view", "rider.create", "rider.update", "rider.assign_outlet")
    def get(self):
        return self.ok(data=self.paginated_list(caller=g.current_user))

    @require_company_user
    @require_permission("outlet.create")
    def post(self):
        caller = g.current_user
        raw = self.get_json()
        assert_same_company_payload(raw, caller)
        data = self.load_schema(OutletCreateSchema, data=raw)
        outlet = self.service.create(data, caller=caller)
        return self.created(
            data=self.service.serialize_item(outlet),
            message="Outlet created successfully.",
        )


class OutletDetailResource(BaseResource):
    service = OutletService

    @require_company_user
    @require_permission("outlet.view")
    def get(self, outlet_id):
        outlet = self.service.get_or_404(outlet_id, caller=g.current_user)
        return self.ok(data=self.service.serialize_item(outlet))

    @require_company_user
    @require_permission("outlet.update")
    def patch(self, outlet_id):
        caller = g.current_user
        outlet = self.service.get_or_404(outlet_id, caller=caller)
        raw = self.get_json()
        assert_same_company_payload(raw, caller)
        data = self.load_schema(OutletUpdateSchema, data=raw, partial=True)
        updated = self.service.update(outlet, data, caller=caller)
        return self.ok(
            data=self.service.serialize_item(updated),
            message="Outlet updated successfully.",
        )


class OutletStatusResource(BaseResource):
    service = OutletService

    @require_company_user
    @require_permission("outlet.toggle_status")
    def patch(self, outlet_id):
        caller = g.current_user
        outlet = self.service.get_or_404(outlet_id, caller=caller)
        data = self.load_schema(StatusToggleSchema, partial=True)
        updated, state = self.service.toggle_status(
            outlet,
            is_active=data.get("is_active"),
            caller=caller,
        )
        return self.ok(
            data=self.service.serialize_item(updated),
            message=f"Outlet {state} successfully.",
        )


class OutletManagersResource(BaseResource):
    service = OutletService

    @require_company_user
    @require_permission("outlet.view", "outlet.assign_manager")
    def get(self, outlet_id):
        outlet = self.service.get_or_404(outlet_id, caller=g.current_user)
        return self.ok(
            data={
                "outlet_id": outlet.id,
                "managers": outlet.to_dict(include_managers=True)["managers"],
            }
        )

    @require_company_user
    @require_permission("outlet.assign_manager")
    def put(self, outlet_id):
        caller = g.current_user
        outlet = self.service.get_or_404(outlet_id, caller=caller)
        data = self.load_schema(OutletManagersSchema, partial=True)
        updated = self.service.replace_managers(outlet, data.get("manager_ids", []), caller=caller)
        return self.ok(
            data=self.service.serialize_item(updated),
            message="Outlet managers updated successfully.",
        )
