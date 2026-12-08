from flask import Blueprint, g, request
from sqlalchemy import or_

from app.common.auth_guard import (
    reject_cross_company_payload,
    require_company_user,
    require_permission,
)
from app.common.responses import apply_sorting, error_response, paginate_query, success_response
from app.common.validators import (
    clean_str,
    parse_int_list,
    parse_status_filter,
    validate_email_value,
    validate_password_value,
)
from app.extensions import db
from app.modules.outlets.models import Outlet, UserOutlet
from app.modules.roles.models import Role
from app.modules.users.models import User

users_bp = Blueprint('users', __name__, url_prefix='/api/users')


def _validate_manager_assignment(company_id: int, manager_id_raw, target_user_id: int = None):
    if manager_id_raw in (None, ''):
        return None, None
    try:
        manager_id = int(manager_id_raw)
    except (TypeError, ValueError):
        return None, ('manager_id must be a valid integer.', 400)

    if target_user_id is not None and manager_id == target_user_id:
        return None, ('A user cannot be assigned as their own reporting manager.', 400)

    manager = db.session.get(User, manager_id)
    if not manager:
        return None, ('Selected reporting manager does not exist.', 400)

    if manager.company_id != company_id:
        return None, ('Reporting manager must belong to the same company.', 403)

    if not manager.is_active:
        return None, ('Selected reporting manager is inactive.', 400)

    return manager.id, None


def _validate_company_outlets(company_id: int, raw_outlet_ids):
    outlet_ids, parse_err = parse_int_list(raw_outlet_ids, field_name='outlet_ids')
    if parse_err:
        return None, (parse_err, 400)
    if not outlet_ids:
        return [], None

    outlets = Outlet.query.filter(Outlet.id.in_(outlet_ids)).all()
    if len(outlets) != len(outlet_ids):
        return None, ('One or more selected outlets do not exist.', 400)

    for outlet in outlets:
        if outlet.company_id != company_id:
            return None, ('Cross-company outlet mapping is forbidden.', 403)

    return outlet_ids, None


@users_bp.route('', methods=['GET'])
@require_company_user
@require_permission('user.view', 'outlet.assign_manager')
def list_users():
    caller = g.current_user
    search = clean_str(request.args.get('search'))
    status_filter = parse_status_filter(request.args.get('status'))
    role_id_raw = request.args.get('role_id')

    query = User.query.filter_by(company_id=caller.company_id)
    if search:
        pattern = f'%{search}%'
        query = query.filter(
            or_(
                User.name.ilike(pattern),
                User.email.ilike(pattern),
                User.phone.ilike(pattern),
            )
        )
    if status_filter is not None:
        query = query.filter(User.is_active.is_(status_filter))
    if role_id_raw not in (None, ''):
        try:
            query = query.filter(User.role_id == int(role_id_raw))
        except (TypeError, ValueError):
            return error_response('Invalid role_id filter.', 400, code='VALIDATION_ERROR')

    query = apply_sorting(
        query,
        {
            'name': User.name,
            'email': User.email,
            'phone': User.phone,
            'role': User.role_id,
            'role_id': User.role_id,
            'manager': User.manager_id,
            'manager_id': User.manager_id,
            'status': User.is_active,
            'is_active': User.is_active,
            'created_at': User.created_at,
        },
        [User.created_at.desc(), User.id.desc()],
    )
    result = paginate_query(query, lambda u: u.to_dict(include_outlets=True))
    return success_response(data=result)


@users_bp.route('/managers', methods=['GET'])
@require_company_user
@require_permission('user.view', 'user.create', 'user.update', 'user.assign_manager')
def list_managers():
    caller = g.current_user
    exclude_id_raw = request.args.get('exclude_user_id')

    query = User.query.filter_by(company_id=caller.company_id, is_active=True)
    if exclude_id_raw not in (None, ''):
        try:
            query = query.filter(User.id != int(exclude_id_raw))
        except (TypeError, ValueError):
            pass

    managers = query.order_by(User.name.asc()).all()
    return success_response(
        data={
            'items': [
                {
                    'id': m.id,
                    'name': m.name,
                    'email': m.email,
                    'role_name': m.role.name if m.role else None,
                }
                for m in managers
            ]
        }
    )


@users_bp.route('', methods=['POST'])
@require_company_user
@require_permission('user.create')
def create_user():
    caller = g.current_user
    data = request.get_json(silent=True) or {}

    cross_err = reject_cross_company_payload(data, caller)
    if cross_err:
        return cross_err

    name = clean_str(data.get('name'))
    phone = clean_str(data.get('phone'))
    password = data.get('password')
    role_id_raw = data.get('role_id')

    errors = {}
    if not name:
        errors['name'] = 'Name is required.'

    ok_email, email_or_err = validate_email_value(data.get('email'))
    if not ok_email:
        errors['email'] = email_or_err

    ok_pwd, pwd_or_err = validate_password_value(password, min_len=6)
    if not ok_pwd:
        errors['password'] = pwd_or_err

    role = None
    if role_id_raw in (None, ''):
        errors['role_id'] = 'Role is required.'
    else:
        try:
            role_id = int(role_id_raw)
            role = db.session.get(Role, role_id)
            if not role or role.company_id != caller.company_id or role.code == 'SUPER_ADMIN':
                errors['role_id'] = 'Selected role is invalid for your company.'
            elif not role.is_active:
                errors['role_id'] = 'Selected role is inactive.'
        except (TypeError, ValueError):
            errors['role_id'] = 'role_id must be a valid integer.'

    if errors:
        return error_response('Validation failed.', 400, errors=errors, code='VALIDATION_ERROR')

    if User.query.filter(db.func.lower(User.email) == email_or_err.lower()).first():
        return error_response(
            'A user with this email already exists.',
            409,
            errors={'email': 'Duplicate email address.'},
            code='DUPLICATE_EMAIL',
        )

    manager_id, mgr_err = _validate_manager_assignment(caller.company_id, data.get('manager_id'))
    if mgr_err:
        msg, code = mgr_err
        return error_response(msg, code, errors={'manager_id': msg}, code='INVALID_MANAGER')

    outlet_ids = []
    if 'outlet_ids' in data and data['outlet_ids'] is not None:
        outlet_ids, outlet_err = _validate_company_outlets(caller.company_id, data['outlet_ids'])
        if outlet_err:
            msg, code = outlet_err
            return error_response(msg, code, errors={'outlet_ids': msg}, code='INVALID_OUTLET_MAPPING')

    new_user = User(
        company_id=caller.company_id,
        role_id=role.id,
        manager_id=manager_id,
        name=name,
        email=email_or_err,
        phone=phone,
        is_active=bool(data.get('is_active', True)),
        created_by=caller.id,
    )
    new_user.set_password(pwd_or_err)
    db.session.add(new_user)
    db.session.flush()

    for oid in outlet_ids:
        db.session.add(UserOutlet(user_id=new_user.id, outlet_id=oid, created_by=caller.id))

    db.session.commit()
    return success_response(
        data=new_user.to_dict(include_outlets=True),
        message='User created successfully.',
        status_code=201,
    )


@users_bp.route('/<int:user_id>', methods=['GET'])
@require_company_user
@require_permission('user.view')
def get_user(user_id):
    caller = g.current_user
    user = db.session.get(User, user_id)
    if not user or user.company_id != caller.company_id:
        return error_response('User not found.', 404, code='NOT_FOUND')
    return success_response(data=user.to_dict(include_outlets=True))


@users_bp.route('/<int:user_id>', methods=['PATCH'])
@require_company_user
@require_permission('user.update', 'user.assign_manager')
def update_user(user_id):
    caller = g.current_user
    user = db.session.get(User, user_id)
    if not user or user.company_id != caller.company_id:
        return error_response('User not found.', 404, code='NOT_FOUND')

    data = request.get_json(silent=True) or {}
    cross_err = reject_cross_company_payload(data, caller)
    if cross_err:
        return cross_err

    errors = {}
    if 'name' in data:
        name = clean_str(data.get('name'))
        if not name:
            errors['name'] = 'Name cannot be empty.'
        else:
            user.name = name

    if 'email' in data:
        ok_email, email_or_err = validate_email_value(data.get('email'))
        if not ok_email:
            errors['email'] = email_or_err
        else:
            dup = User.query.filter(
                db.func.lower(User.email) == email_or_err.lower(),
                User.id != user.id,
            ).first()
            if dup:
                errors['email'] = 'Email is already in use by another user.'
            else:
                user.email = email_or_err

    if 'phone' in data:
        user.phone = clean_str(data.get('phone'))

    if 'password' in data and data['password']:
        ok_pwd, pwd_or_err = validate_password_value(data['password'], min_len=6)
        if not ok_pwd:
            errors['password'] = pwd_or_err
        else:
            user.set_password(pwd_or_err)

    if 'role_id' in data and data['role_id'] not in (None, ''):
        try:
            role_id = int(data['role_id'])
            role = db.session.get(Role, role_id)
            if not role or role.company_id != caller.company_id or role.code == 'SUPER_ADMIN':
                errors['role_id'] = 'Selected role is invalid for your company.'
            elif not role.is_active:
                errors['role_id'] = 'Selected role is inactive.'
            else:
                user.role_id = role.id
        except (TypeError, ValueError):
            errors['role_id'] = 'role_id must be a valid integer.'

    if 'manager_id' in data:
        manager_id, mgr_err = _validate_manager_assignment(
            caller.company_id,
            data.get('manager_id'),
            target_user_id=user.id,
        )
        if mgr_err:
            msg, code = mgr_err
            return error_response(msg, code, errors={'manager_id': msg}, code='INVALID_MANAGER')
        user.manager_id = manager_id

    if 'outlet_ids' in data:
        outlet_ids, outlet_err = _validate_company_outlets(caller.company_id, data['outlet_ids'])
        if outlet_err:
            msg, code = outlet_err
            return error_response(msg, code, errors={'outlet_ids': msg}, code='INVALID_OUTLET_MAPPING')
        UserOutlet.query.filter_by(user_id=user.id).delete()
        for oid in outlet_ids:
            db.session.add(UserOutlet(user_id=user.id, outlet_id=oid, created_by=caller.id))

    if 'is_active' in data and isinstance(data['is_active'], bool):
        if user.id == caller.id and not data['is_active']:
            errors['is_active'] = 'You cannot deactivate your own account.'
        else:
            user.is_active = data['is_active']

    if errors:
        return error_response('Validation failed.', 400, errors=errors, code='VALIDATION_ERROR')

    db.session.commit()
    return success_response(data=user.to_dict(include_outlets=True), message='User updated successfully.')


@users_bp.route('/<int:user_id>/status', methods=['PATCH'])
@require_company_user
@require_permission('user.toggle_status')
def toggle_user_status(user_id):
    caller = g.current_user
    user = db.session.get(User, user_id)
    if not user or user.company_id != caller.company_id:
        return error_response('User not found.', 404, code='NOT_FOUND')

    data = request.get_json(silent=True) or {}
    new_status = data['is_active'] if isinstance(data.get('is_active'), bool) else (not user.is_active)

    if user.id == caller.id and not new_status:
        return error_response('You cannot deactivate your own account.', 400, code='SELF_DEACTIVATION_FORBIDDEN')

    user.is_active = new_status
    db.session.commit()
    state = 'activated' if user.is_active else 'deactivated'
    return success_response(data=user.to_dict(include_outlets=True), message=f'User {state} successfully.')


@users_bp.route('/<int:user_id>/outlets', methods=['PUT'])
@require_company_user
@require_permission('outlet.assign_manager', 'user.update')
def update_user_outlets(user_id):
    caller = g.current_user
    user = db.session.get(User, user_id)
    if not user or user.company_id != caller.company_id:
        return error_response('User not found.', 404, code='NOT_FOUND')

    data = request.get_json(silent=True) or {}
    outlet_ids, outlet_err = _validate_company_outlets(caller.company_id, data.get('outlet_ids', []))
    if outlet_err:
        msg, code = outlet_err
        return error_response(msg, code, errors={'outlet_ids': msg}, code='INVALID_OUTLET_MAPPING')

    UserOutlet.query.filter_by(user_id=user.id).delete()
    for oid in outlet_ids:
        db.session.add(UserOutlet(user_id=user.id, outlet_id=oid, created_by=caller.id))

    db.session.commit()
    return success_response(data=user.to_dict(include_outlets=True), message='User outlet assignments updated.')
