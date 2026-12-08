from flask import Blueprint

from app.modules.roles.resources import (
    PermissionCatalogueResource,
    RoleDetailResource,
    RoleListResource,
    RoleStatusResource,
)
from app.utils.resource import register_resource

roles_bp = Blueprint('roles', __name__, url_prefix='/api')

register_resource(roles_bp, PermissionCatalogueResource, '/permissions', 'permissions_catalogue')
register_resource(roles_bp, RoleListResource, '/roles', 'roles_list')
register_resource(roles_bp, RoleDetailResource, '/roles/<int:role_id>', 'roles_detail')
register_resource(roles_bp, RoleStatusResource, '/roles/<int:role_id>/status', 'roles_status')
