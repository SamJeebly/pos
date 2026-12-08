import os
import uuid

from flask import current_app, g, request, send_from_directory
from sqlalchemy.exc import IntegrityError
from werkzeug.utils import secure_filename

from app.extensions import db
from app.modules.auth.models import TokenBlocklist
from app.modules.auth.schemas import (
    ChangePasswordSchema,
    LoginSchema,
    ProfileUpdateSchema,
    RegisterSchema,
)
from app.modules.companies.models import Company
from app.modules.roles.service import ensure_company_admin_role
from app.modules.users.models import User
from app.utils.auth_guard import generate_access_token, require_auth
from app.utils.resource import BaseResource
from app.utils.validators import clean_str, slugify_code

ALLOWED_AVATAR_EXTS = {'.png', '.jpg', '.jpeg', '.webp', '.gif'}


class RegisterResource(BaseResource):
    def post(self):
        data = self.load_schema(RegisterSchema)
        company_name = data['company_name']
        email = data['email'].lower()
        code = data['company_code'].upper() if data.get('company_code') else slugify_code(company_name, fallback='COMP')

        if Company.query.filter(db.func.lower(Company.name) == company_name.lower()).first():
            return self.fail(
                'A company with this name already exists.',
                409,
                errors={'company_name': 'Duplicate company name.'},
                code='DUPLICATE_COMPANY',
            )

        if Company.query.filter(db.func.lower(Company.code) == code.lower()).first():
            return self.fail(
                'A company with this code already exists.',
                409,
                errors={'company_code': 'Duplicate company code.'},
                code='DUPLICATE_COMPANY_CODE',
            )

        try:
            company = Company(
                name=company_name,
                code=code,
                email=email,
                phone=clean_str(data.get('phone')),
                address=clean_str(data.get('address')),
                is_active=True,
            )
            db.session.add(company)
            db.session.flush()

            admin_role = ensure_company_admin_role(company.id)

            if User.query.filter(db.func.lower(User.email) == email).first():
                db.session.rollback()
                return self.fail(
                    'An account with this email already exists.',
                    409,
                    errors={'email': 'Email already registered.'},
                    code='DUPLICATE_EMAIL',
                )

            user = User(
                company_id=company.id,
                role_id=admin_role.id,
                name=data['name'],
                email=email,
                phone=clean_str(data.get('phone')),
                is_active=True,
            )
            user.set_password(data['password'])
            db.session.add(user)
            db.session.commit()
        except IntegrityError as exc:
            db.session.rollback()
            return self.fail(
                f'Registration failed and was rolled back: {str(exc.orig)}',
                409,
                code='REGISTRATION_CONFLICT',
            )
        except Exception:
            db.session.rollback()
            raise

        token, _ = generate_access_token(user)
        return self.created(
            data={
                'access_token': token,
                'token_type': 'Bearer',
                'user': user.to_dict(include_outlets=True, include_permissions=True),
            },
            message='Registration successful. Welcome to ODMS!',
        )


class LoginResource(BaseResource):
    def post(self):
        data = self.load_schema(LoginSchema)
        email = data['email'].lower()
        user = User.query.filter_by(email=email).first()
        if not user or not user.check_password(data['password']):
            return self.fail('Invalid email or password.', 401, code='INVALID_CREDENTIALS')

        if not user.is_active:
            return self.fail('Your account has been deactivated. Contact an administrator.', 403, code='USER_INACTIVE')

        if not user.role or not user.role.is_active:
            return self.fail('Your assigned role is inactive.', 403, code='ROLE_INACTIVE')

        if not user.is_super_admin:
            if not user.company or not user.company.is_active:
                return self.fail('Your company account is inactive.', 403, code='COMPANY_INACTIVE')

        token, _ = generate_access_token(user)
        return self.ok(
            data={
                'access_token': token,
                'token_type': 'Bearer',
                'user': user.to_dict(include_outlets=True, include_permissions=True),
            },
            message='Login successful.',
        )


class MeResource(BaseResource):
    decorators = [require_auth]

    def get(self):
        return self.ok(
            data=g.current_user.to_dict(include_outlets=True, include_permissions=True),
            message='Current user fetched successfully.',
        )


class LogoutResource(BaseResource):
    decorators = [require_auth]

    def post(self):
        jti = g.jwt_payload.get('jti')
        if jti and not TokenBlocklist.query.filter_by(jti=jti).first():
            db.session.add(TokenBlocklist(jti=jti))
            db.session.commit()
        return self.ok(data={'logged_out': True}, message='Logged out successfully.')


class ProfileResource(BaseResource):
    decorators = [require_auth]

    def patch(self):
        user = g.current_user
        data = self.load_schema(ProfileUpdateSchema, partial=True)
        if 'name' in data:
            user.name = data['name']
        if 'phone' in data:
            user.phone = clean_str(data['phone'])
        db.session.commit()
        return self.ok(
            data=user.to_dict(include_outlets=True, include_permissions=True),
            message='Profile updated successfully.',
        )


class AvatarUploadResource(BaseResource):
    decorators = [require_auth]

    def post(self):
        user = g.current_user
        if 'avatar' not in request.files:
            return self.fail('No image file uploaded (field "avatar" required).', 400, code='MISSING_FILE')

        file = request.files['avatar']
        if not file or not file.filename:
            return self.fail('Please choose a valid image file.', 400, code='EMPTY_FILENAME')

        ext = os.path.splitext(secure_filename(file.filename))[1].lower()
        if ext not in ALLOWED_AVATAR_EXTS:
            return self.fail(
                'Unsupported image format. Allowed: PNG, JPG, JPEG, WEBP, GIF.',
                400,
                code='INVALID_FILE_TYPE',
            )

        avatars_dir = os.path.join(current_app.instance_path, 'uploads', 'avatars')
        os.makedirs(avatars_dir, exist_ok=True)
        filename = f'user_{user.id}_{uuid.uuid4().hex[:10]}{ext}'
        file.save(os.path.join(avatars_dir, filename))

        user.avatar_url = f'/api/auth/avatars/{filename}'
        db.session.commit()
        return self.ok(
            data=user.to_dict(include_outlets=True, include_permissions=True),
            message='Profile photo uploaded successfully.',
        )


class AvatarServeResource(BaseResource):
    def get(self, filename):
        avatars_dir = os.path.join(current_app.instance_path, 'uploads', 'avatars')
        return send_from_directory(avatars_dir, filename)


class ChangePasswordResource(BaseResource):
    decorators = [require_auth]

    def post(self):
        user = g.current_user
        data = self.load_schema(ChangePasswordSchema)
        if not user.check_password(data['current_password']):
            return self.fail(
                'Current password is incorrect.',
                400,
                errors={'current_password': 'Incorrect current password.'},
                code='INVALID_CURRENT_PASSWORD',
            )
        if data['current_password'] == data['new_password']:
            return self.fail(
                'New password must be different from your current password.',
                400,
                errors={'new_password': 'Must differ from current password.'},
                code='SAME_PASSWORD',
            )
        user.set_password(data['new_password'])
        db.session.commit()
        return self.ok(data={'password_changed': True}, message='Password updated successfully.')
