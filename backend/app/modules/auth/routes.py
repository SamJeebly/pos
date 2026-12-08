import os
import uuid

from flask import Blueprint, current_app, g, request, send_from_directory
from sqlalchemy.exc import IntegrityError
from werkzeug.utils import secure_filename

from app.common.auth_guard import generate_access_token, require_auth
from app.common.responses import error_response, success_response
from app.common.validators import (
    clean_str,
    slugify_code,
    validate_email_value,
    validate_password_value,
)   
from app.extensions import db
from app.modules.auth.models import TokenBlocklist
from app.modules.companies.models import Company
from app.modules.roles.service import ensure_company_admin_role
from app.modules.users.models import User

auth_bp = Blueprint('auth', __name__, url_prefix='/api/auth')
ALLOWED_AVATAR_EXTS = {'.png', '.jpg', '.jpeg', '.webp', '.gif'}


@auth_bp.route('/register', methods=['POST'])
def register():
    """
    Self-service Company + Company Admin registration in a single atomic transaction.
    Creates the company, provisions its COMPANY_ADMIN system role, creates the admin user,
    and returns a valid JWT access token.
    """
    data = request.get_json(silent=True) or {}

    company_name = clean_str(data.get('company_name'))
    company_code = clean_str(data.get('company_code'))
    name = clean_str(data.get('name'))
    phone = clean_str(data.get('phone'))
    password = data.get('password')

    errors = {}
    if not company_name:
        errors['company_name'] = 'Company name is required.'
    if not name:
        errors['name'] = 'Full name is required.'

    ok_email, email_or_err = validate_email_value(data.get('email'))
    if not ok_email:
        errors['email'] = email_or_err

    ok_pwd, pwd_or_err = validate_password_value(password, min_len=6)
    if not ok_pwd:
        errors['password'] = pwd_or_err

    if errors:
        return error_response('Validation failed.', 400, errors=errors, code='VALIDATION_ERROR')

    code = company_code.upper() if company_code else slugify_code(company_name, fallback='COMP')

    if Company.query.filter(db.func.lower(Company.name) == company_name.lower()).first():
        return error_response(
            'A company with this name already exists.',
            409,
            errors={'company_name': 'Duplicate company name.'},
            code='DUPLICATE_COMPANY',
        )

    if Company.query.filter(db.func.lower(Company.code) == code.lower()).first():
        return error_response(
            'A company with this code already exists.',
            409,
            errors={'company_code': 'Duplicate company code.'},
            code='DUPLICATE_COMPANY_CODE',
        )

    try:
        company = Company(
            name=company_name,
            code=code,
            email=email_or_err,
            phone=phone,
            address=clean_str(data.get('address')),
            is_active=True,
        )
        db.session.add(company)
        db.session.flush()

        admin_role = ensure_company_admin_role(company.id)

        if User.query.filter(db.func.lower(User.email) == email_or_err.lower()).first():
            db.session.rollback()
            return error_response(
                'An account with this email already exists.',
                409,
                errors={'email': 'Email already registered.'},
                code='DUPLICATE_EMAIL',
            )

        user = User(
            company_id=company.id,
            role_id=admin_role.id,
            name=name,
            email=email_or_err,
            phone=phone,
            is_active=True,
        )
        user.set_password(pwd_or_err)
        db.session.add(user)
        db.session.commit()
    except IntegrityError as exc:
        db.session.rollback()
        return error_response(
            f'Registration failed and was rolled back: {str(exc.orig)}',
            409,
            code='REGISTRATION_CONFLICT',
        )
    except Exception:
        db.session.rollback()
        raise

    token, _ = generate_access_token(user)
    return success_response(
        data={
            'access_token': token,
            'token_type': 'Bearer',
            'user': user.to_dict(include_outlets=True, include_permissions=True),
        },
        message='Registration successful. Welcome to ODMS!',
        status_code=201,
    )


@auth_bp.route('/login', methods=['POST'])
def login():
    data = request.get_json(silent=True) or {}
    email_raw = clean_str(data.get('email'))
    password = data.get('password')

    errors = {}
    if not email_raw:
        errors['email'] = 'Email is required.'
    else:
        ok, normalized_or_err = validate_email_value(email_raw)
        if not ok:
            errors['email'] = normalized_or_err
        else:
            email_raw = normalized_or_err

    if not password:
        errors['password'] = 'Password is required.'

    if errors:
        return error_response('Validation failed.', 400, errors=errors, code='VALIDATION_ERROR')

    user = User.query.filter_by(email=email_raw).first()
    if not user or not user.check_password(password):
        return error_response('Invalid email or password.', 401, code='INVALID_CREDENTIALS')

    if not user.is_active:
        return error_response('Your account has been deactivated. Contact an administrator.', 403, code='USER_INACTIVE')

    if not user.role or not user.role.is_active:
        return error_response('Your assigned role is inactive.', 403, code='ROLE_INACTIVE')

    if not user.is_super_admin:
        if not user.company or not user.company.is_active:
            return error_response('Your company account is inactive.', 403, code='COMPANY_INACTIVE')

    token, _ = generate_access_token(user)
    return success_response(
        data={
            'access_token': token,
            'token_type': 'Bearer',
            'user': user.to_dict(include_outlets=True, include_permissions=True),
        },
        message='Login successful.',
    )


@auth_bp.route('/me', methods=['GET'])
@require_auth
def me():
    return success_response(
        data=g.current_user.to_dict(include_outlets=True, include_permissions=True),
        message='Current user fetched successfully.',
    )


@auth_bp.route('/logout', methods=['POST'])
@require_auth
def logout():
    jti = g.jwt_payload.get('jti')
    if jti and not TokenBlocklist.query.filter_by(jti=jti).first():
        db.session.add(TokenBlocklist(jti=jti))
        db.session.commit()
    return success_response(data={'logged_out': True}, message='Logged out successfully.')


@auth_bp.route('/change-password', methods=['POST'])
@require_auth
def change_password():
    user = g.current_user
    data = request.get_json(silent=True) or {}
    current_password = data.get('current_password')
    new_password = data.get('new_password')

    errors = {}
    if not current_password:
        errors['current_password'] = 'Current password is required.'
    ok_pwd, pwd_or_err = validate_password_value(new_password, min_len=6)
    if not ok_pwd:
        errors['new_password'] = pwd_or_err

    if errors:
        return error_response('Validation failed.', 400, errors=errors, code='VALIDATION_ERROR')

    if not user.check_password(current_password):
        return error_response('Current password is incorrect.', 400, errors={'current_password': 'Incorrect current password.'}, code='INVALID_CURRENT_PASSWORD')

    if current_password == new_password:
        return error_response('New password must be different from your current password.', 400, errors={'new_password': 'Must differ from current password.'}, code='SAME_PASSWORD')

    user.set_password(pwd_or_err)
    db.session.commit()
    return success_response(data={'password_changed': True}, message='Password updated successfully.')


@auth_bp.route('/profile', methods=['PATCH'])
@require_auth
def update_profile():
    user = g.current_user
    data = request.get_json(silent=True) or {}
    errors = {}

    if 'name' in data:
        name = clean_str(data.get('name'))
        if not name:
            errors['name'] = 'Name cannot be empty.'
        else:
            user.name = name

    if 'phone' in data:
        user.phone = clean_str(data.get('phone'))

    if errors:
        return error_response('Validation failed.', 400, errors=errors, code='VALIDATION_ERROR')

    db.session.commit()
    return success_response(
        data=user.to_dict(include_outlets=True, include_permissions=True),
        message='Profile updated successfully.',
    )


@auth_bp.route('/profile/avatar', methods=['POST'])
@require_auth
def upload_avatar():
    user = g.current_user
    if 'avatar' not in request.files:
        return error_response('No image file uploaded (field "avatar" required).', 400, code='MISSING_FILE')

    file = request.files['avatar']
    if not file or not file.filename:
        return error_response('Please choose a valid image file.', 400, code='EMPTY_FILENAME')

    ext = os.path.splitext(secure_filename(file.filename))[1].lower()
    if ext not in ALLOWED_AVATAR_EXTS:
        return error_response(
            'Unsupported image format. Allowed: PNG, JPG, JPEG, WEBP, GIF.',
            400,
            code='INVALID_FILE_TYPE',
        )

    avatars_dir = os.path.join(current_app.instance_path, 'uploads', 'avatars')
    os.makedirs(avatars_dir, exist_ok=True)

    filename = f'user_{user.id}_{uuid.uuid4().hex[:10]}{ext}'
    save_path = os.path.join(avatars_dir, filename)
    file.save(save_path)

    user.avatar_url = f'/api/auth/avatars/{filename}'
    db.session.commit()
    return success_response(
        data=user.to_dict(include_outlets=True, include_permissions=True),
        message='Profile photo uploaded successfully.',
    )


@auth_bp.route('/avatars/<path:filename>', methods=['GET'])
def serve_avatar(filename):
    avatars_dir = os.path.join(current_app.instance_path, 'uploads', 'avatars')
    return send_from_directory(avatars_dir, filename)
