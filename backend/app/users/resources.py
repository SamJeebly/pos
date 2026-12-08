"""HTTP Resource handlers for company user management endpoints."""

from flask import g, request

from app.core.resources import BaseResource, ModelResource
from app.core.schemas import StatusToggleSchema
from app.core.security import (
    assert_same_company_payload,
    require_company_user,
    require_permission,
)
from app.users.schemas import UserCreateSchema, UserOutletsSchema, UserUpdateSchema
from app.users.services import UserService


class UserListResource(ModelResource):
    service = UserService

    @require_company_user
    @require_permission("user.view", "outlet.assign_manager")
    def get(self):
        return self.ok(data=self.paginated_list(caller=g.current_user))

    @require_company_user
    @require_permission("user.create")
    def post(self):
        caller = g.current_user
        raw = self.get_json()
        assert_same_company_payload(raw, caller)
        data = self.load_schema(UserCreateSchema, data=raw)
        user = self.service.create(data, caller=caller)
        return self.created(
            data=self.service.serialize_item(user),
            message="User created successfully.",
        )


class UserManagersResource(BaseResource):
    service = UserService

    @require_company_user
    @require_permission("user.view", "user.create", "user.update", "user.assign_manager")
    def get(self):
        data = self.service.list_eligible_managers(
            g.current_user,
            exclude_user_id=request.args.get("exclude_user_id"),
        )
        return self.ok(data=data)


class UserDetailResource(BaseResource):
    service = UserService

    @require_company_user
    @require_permission("user.view")
    def get(self, user_id):
        user = self.service.get_or_404(user_id, caller=g.current_user)
        return self.ok(data=self.service.serialize_item(user))

    @require_company_user
    @require_permission("user.update", "user.assign_manager")
    def patch(self, user_id):
        caller = g.current_user
        user = self.service.get_or_404(user_id, caller=caller)
        raw = self.get_json()
        assert_same_company_payload(raw, caller)
        data = self.load_schema(UserUpdateSchema, data=raw, partial=True)
        updated = self.service.update(user, data, caller=caller)
        return self.ok(
            data=self.service.serialize_item(updated),
            message="User updated successfully.",
        )


class UserStatusResource(BaseResource):
    service = UserService

    @require_company_user
    @require_permission("user.toggle_status")
    def patch(self, user_id):
        caller = g.current_user
        user = self.service.get_or_404(user_id, caller=caller)
        data = self.load_schema(StatusToggleSchema, partial=True)
        updated, state = self.service.toggle_status(
            user,
            is_active=data.get("is_active"),
            caller=caller,
        )
        return self.ok(
            data=self.service.serialize_item(updated),
            message=f"User {state} successfully.",
        )


class UserOutletsResource(BaseResource):
    service = UserService

    @require_company_user
    @require_permission("outlet.assign_manager", "user.update")
    def put(self, user_id):
        caller = g.current_user
        user = self.service.get_or_404(user_id, caller=caller)
        data = self.load_schema(UserOutletsSchema, partial=True)
        updated = self.service.replace_outlets(user, data.get("outlet_ids", []), caller=caller)
        return self.ok(
            data=self.service.serialize_item(updated),
            message="User outlet assignments updated.",
        )
