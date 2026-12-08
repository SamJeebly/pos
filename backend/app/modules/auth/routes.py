from flask import Blueprint

from app.modules.auth.resources import (
    AvatarServeResource,
    AvatarUploadResource,
    ChangePasswordResource,
    LoginResource,
    LogoutResource,
    MeResource,
    ProfileResource,
    RegisterResource,
)
from app.utils.resource import register_resource

auth_bp = Blueprint('auth', __name__, url_prefix='/api/auth')

register_resource(auth_bp, RegisterResource, '/register', 'auth_register')
register_resource(auth_bp, LoginResource, '/login', 'auth_login')
register_resource(auth_bp, MeResource, '/me', 'auth_me')
register_resource(auth_bp, LogoutResource, '/logout', 'auth_logout')
register_resource(auth_bp, ProfileResource, '/profile', 'auth_profile')
register_resource(auth_bp, AvatarUploadResource, '/profile/avatar', 'auth_avatar_upload')
register_resource(auth_bp, AvatarServeResource, '/avatars/<path:filename>', 'auth_avatar_serve')
register_resource(auth_bp, ChangePasswordResource, '/change-password', 'auth_change_password')
