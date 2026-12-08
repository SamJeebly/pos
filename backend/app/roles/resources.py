"""HTTP Resource handlers for roles and fixed permission catalogue endpoints."""

from flask import g

from app.core.resources import BaseResource, ModelResource
from app.core.schemas import StatusToggleSchema
from app.core.security import (
    assert_same_company_payload,
    require_auth,
    require_company_user,
    require_permission,
)
from app.roles.schemas import RoleCreateSchema, RoleUpdateSchema
from app.roles.services import RoleService


class PermissionCatalogueResource(BaseResource):
    decorators = [require_auth]

    def get(self):
        return self.ok(data=RoleService.get_permission_catalogue(g.current_user.is_super_admin))


class RoleListResource(ModelResource):
    service = RoleService

    @require_company_user
    @require_permission("role.view", "user.create", "user.update")
    def get(self):
        return self.ok(data=self.paginated_list(caller=g.current_user))

    @require_company_user
    @require_permission("role.create")
    def post(self):
        caller = g.current_user
        raw = self.get_json()
        assert_same_company_payload(raw, caller)
        data = self.load_schema(RoleCreateSchema, data=raw)
        role = self.service.create(data, caller=caller)
        return self.created(data=role.to_dict(), message="Custom role created successfully.")


class RoleDetailResource(BaseResource):
    service = RoleService

    @require_company_user
    @require_permission("role.view")
    def get(self, role_id):
        role = self.service.get_or_404(role_id, caller=g.current_user)
        return self.ok(data=role.to_dict())

    @require_company_user
    @require_permission("role.update")
    def patch(self, role_id):
        caller = g.current_user
        role = self.service.get_or_404(role_id, caller=caller)
        self.service.ensure_mutable(role)
        raw = self.get_json()
        assert_same_company_payload(raw, caller)
        data = self.load_schema(RoleUpdateSchema, data=raw, partial=True)
        updated = self.service.update(role, data, caller=caller)
        return self.ok(data=updated.to_dict(), message="Custom role updated successfully.")


class RoleStatusResource(BaseResource):
    service = RoleService

    @require_company_user
    @require_permission("role.toggle_status")
    def patch(self, role_id):
        caller = g.current_user
        role = self.service.get_or_404(role_id, caller=caller)
        data = self.load_schema(StatusToggleSchema, partial=True)
        updated, state = self.service.toggle_status(
            role,
            is_active=data.get("is_active"),
            caller=caller,
        )
        return self.ok(data=updated.to_dict(), message=f"Role {state} successfully.")
