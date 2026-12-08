from flask import Blueprint

from app.modules.users.resources import (
    UserDetailResource,
    UserListResource,
    UserManagersResource,
    UserOutletsResource,
    UserStatusResource,
)
from app.utils.resource import register_resource

users_bp = Blueprint('users', __name__, url_prefix='/api/users')

register_resource(users_bp, UserListResource, '', 'users_list')
register_resource(users_bp, UserManagersResource, '/managers', 'users_managers')
register_resource(users_bp, UserDetailResource, '/<int:user_id>', 'users_detail')
register_resource(users_bp, UserStatusResource, '/<int:user_id>/status', 'users_status')
register_resource(users_bp, UserOutletsResource, '/<int:user_id>/outlets', 'users_outlets')
