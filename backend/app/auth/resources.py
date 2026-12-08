"""HTTP Resource handlers for authentication and current-user profile endpoints."""

from flask import g, request, send_from_directory

from app.auth.schemas import (
    ChangePasswordSchema,
    LoginSchema,
    ProfileUpdateSchema,
    RegisterSchema,
)
from app.auth.services import AuthService
from app.core.resources import BaseResource
from app.core.security import require_auth


class RegisterResource(BaseResource):
    def post(self):
        data = self.load_schema(RegisterSchema)
        result = AuthService.register(data)
        return self.created(data=result, message="Registration successful. Welcome to ODMS!")


class LoginResource(BaseResource):
    def post(self):
        data = self.load_schema(LoginSchema)
        result = AuthService.login(data)
        return self.ok(data=result, message="Login successful.")


class MeResource(BaseResource):
    decorators = [require_auth]

    def get(self):
        return self.ok(
            data=g.current_user.to_dict(include_outlets=True, include_permissions=True),
            message="Current user fetched successfully.",
        )


class LogoutResource(BaseResource):
    decorators = [require_auth]

    def post(self):
        result = AuthService.logout(g.jwt_payload)
        return self.ok(data=result, message="Logged out successfully.")


class ProfileResource(BaseResource):
    decorators = [require_auth]

    def patch(self):
        data = self.load_schema(ProfileUpdateSchema, partial=True)
        result = AuthService.update_profile(g.current_user, data)
        return self.ok(data=result, message="Profile updated successfully.")


class AvatarUploadResource(BaseResource):
    decorators = [require_auth]

    def post(self):
        result = AuthService.upload_avatar(g.current_user, request.files)
        return self.ok(data=result, message="Profile photo uploaded successfully.")


class AvatarServeResource(BaseResource):
    def get(self, filename):
        return send_from_directory(AuthService.get_avatars_directory(), filename)


class ChangePasswordResource(BaseResource):
    decorators = [require_auth]

    def post(self):
        data = self.load_schema(ChangePasswordSchema)
        result = AuthService.change_password(g.current_user, data)
        return self.ok(data=result, message="Password updated successfully.")
