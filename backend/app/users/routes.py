from flask import Blueprint

from app.core.resources import register_resource
from app.users.resources import (
    UserDetailResource,
    UserListResource,
    UserManagersResource,
    UserOutletsResource,
    UserStatusResource,
)

users_bp = Blueprint("users", __name__, url_prefix="/api/users")

register_resource(users_bp, UserListResource, "", "users_list")
register_resource(users_bp, UserManagersResource, "/managers", "users_managers")
register_resource(users_bp, UserDetailResource, "/<int:user_id>", "users_detail")
register_resource(users_bp, UserStatusResource, "/<int:user_id>/status", "users_status")
register_resource(users_bp, UserOutletsResource, "/<int:user_id>/outlets", "users_outlets")
