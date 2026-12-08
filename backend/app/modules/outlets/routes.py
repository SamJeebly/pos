from flask import Blueprint, g, request
from sqlalchemy import or_

from app.common.auth_guard import (
    get_allowed_outlet_ids,
    reject_cross_company_payload,
    require_company_user,
    require_permission,
)
from app.common.responses import apply_sorting, error_response, paginate_query, success_response
from app.common.validators import clean_str, parse_int_list, parse_status_filter, slugify_code
from app.extensions import db
from app.modules.outlets.models import Outlet, UserOutlet
from app.modules.users.models import User

outlets_bp = Blueprint('outlets', __name__, url_prefix='/api/outlets')


def _check_outlet_access(outlet: Outlet, caller: User):
    if not outlet or outlet.company_id != caller.company_id:
        return error_response('Outlet not found.', 404, code='NOT_FOUND')
    allowed_ids = get_allowed_outlet_ids(caller)
    if allowed_ids is not None and outlet.id not in allowed_ids:
        return error_response(
            'Access denied. You can only access outlets assigned to you.',
            403,
            code='OUTLET_SCOPE_DENIED',
        )
    return None


def _validate_company_users(company_id: int, raw_user_ids):
    user_ids, parse_err = parse_int_list(raw_user_ids, field_name='manager_ids')
    if parse_err:
        return None, (parse_err, 400)
    if not user_ids:
        return [], None

    users = User.query.filter(User.id.in_(user_ids)).all()
    if len(users) != len(user_ids):
        return None, ('One or more selected users do not exist.', 400)

    for u in users:
        if u.company_id != company_id:
            return None, ('Cross-company user-outlet mapping is forbidden.', 403)

    return user_ids, None


@outlets_bp.route('', methods=['GET'])
@require_company_user
@require_permission('outlet.view', 'rider.create', 'rider.update', 'rider.assign_outlet')
def list_outlets():
    caller = g.current_user
    search = clean_str(request.args.get('search'))
    status_filter = parse_status_filter(request.args.get('status'))
    allowed_ids = get_allowed_outlet_ids(caller)

    query = Outlet.query.filter_by(company_id=caller.company_id)
    if allowed_ids is not None:
        if allowed_ids:
            query = query.filter(Outlet.id.in_(allowed_ids))
        else:
            query = query.filter(False)

    if search:
        pattern = f'%{search}%'
        query = query.filter(
            or_(
                Outlet.name.ilike(pattern),
                Outlet.code.ilike(pattern),
                Outlet.city.ilike(pattern),
                Outlet.address.ilike(pattern),
            )
        )
    if status_filter is not None:
        query = query.filter(Outlet.is_active.is_(status_filter))

    query = apply_sorting(
        query,
        {
            'name': Outlet.name,
            'code': Outlet.code,
            'city': Outlet.city,
            'phone': Outlet.phone,
            'status': Outlet.is_active,
            'is_active': Outlet.is_active,
            'created_at': Outlet.created_at,
        },
        [Outlet.created_at.desc(), Outlet.id.desc()],
    )
    result = paginate_query(query, lambda o: o.to_dict(include_managers=True))
    return success_response(data=result)


@outlets_bp.route('', methods=['POST'])
@require_company_user
@require_permission('outlet.create')
def create_outlet():
    caller = g.current_user
    data = request.get_json(silent=True) or {}

    cross_err = reject_cross_company_payload(data, caller)
    if cross_err:
        return cross_err

    name = clean_str(data.get('name'))
    if not name:
        return error_response('Validation failed.', 400, errors={'name': 'Outlet name is required.'}, code='VALIDATION_ERROR')

    dup = Outlet.query.filter(
        Outlet.company_id == caller.company_id,
        db.func.lower(Outlet.name) == name.lower(),
    ).first()
    if dup:
        return error_response(
            'An outlet with this name already exists in your company.',
            409,
            errors={'name': 'Duplicate outlet name.'},
            code='DUPLICATE_OUTLET',
        )

    manager_ids = []
    if 'manager_ids' in data and data['manager_ids'] is not None:
        manager_ids, mgr_err = _validate_company_users(caller.company_id, data['manager_ids'])
        if mgr_err:
            msg, code = mgr_err
            return error_response(msg, code, errors={'manager_ids': msg}, code='INVALID_OUTLET_MANAGER')

    code_val = clean_str(data.get('code'))
    outlet = Outlet(
        company_id=caller.company_id,
        name=name,
        code=code_val.upper() if code_val else slugify_code(name, fallback='OUTLET'),
        address=clean_str(data.get('address')),
        city=clean_str(data.get('city')),
        phone=clean_str(data.get('phone')),
        is_active=bool(data.get('is_active', True)),
        created_by=caller.id,
    )
    db.session.add(outlet)
    db.session.flush()

    for uid in manager_ids:
        db.session.add(UserOutlet(user_id=uid, outlet_id=outlet.id, created_by=caller.id))

    db.session.commit()
    return success_response(
        data=outlet.to_dict(include_managers=True),
        message='Outlet created successfully.',
        status_code=201,
    )


@outlets_bp.route('/<int:outlet_id>', methods=['GET'])
@require_company_user
@require_permission('outlet.view')
def get_outlet(outlet_id):
    caller = g.current_user
    outlet = db.session.get(Outlet, outlet_id)
    access_err = _check_outlet_access(outlet, caller)
    if access_err:
        return access_err
    return success_response(data=outlet.to_dict(include_managers=True))


@outlets_bp.route('/<int:outlet_id>', methods=['PATCH'])
@require_company_user
@require_permission('outlet.update')
def update_outlet(outlet_id):
    caller = g.current_user
    outlet = db.session.get(Outlet, outlet_id)
    access_err = _check_outlet_access(outlet, caller)
    if access_err:
        return access_err

    data = request.get_json(silent=True) or {}
    cross_err = reject_cross_company_payload(data, caller)
    if cross_err:
        return cross_err

    errors = {}
    if 'name' in data:
        name = clean_str(data.get('name'))
        if not name:
            errors['name'] = 'Outlet name cannot be empty.'
        else:
            dup = Outlet.query.filter(
                Outlet.company_id == caller.company_id,
                db.func.lower(Outlet.name) == name.lower(),
                Outlet.id != outlet.id,
            ).first()
            if dup:
                errors['name'] = 'Another outlet already uses this name.'
            else:
                outlet.name = name

    if 'code' in data:
        code_val = clean_str(data.get('code'))
        outlet.code = code_val.upper() if code_val else None

    if 'address' in data:
        outlet.address = clean_str(data.get('address'))

    if 'city' in data:
        outlet.city = clean_str(data.get('city'))

    if 'phone' in data:
        outlet.phone = clean_str(data.get('phone'))

    if 'is_active' in data and isinstance(data['is_active'], bool):
        outlet.is_active = data['is_active']

    if 'manager_ids' in data:
        if not caller.is_company_admin and 'outlet.assign_manager' not in caller.permissions:
            return error_response('Permission denied to assign outlet managers.', 403, code='PERMISSION_DENIED')
        manager_ids, mgr_err = _validate_company_users(caller.company_id, data['manager_ids'])
        if mgr_err:
            msg, code = mgr_err
            return error_response(msg, code, errors={'manager_ids': msg}, code='INVALID_OUTLET_MANAGER')
        UserOutlet.query.filter_by(outlet_id=outlet.id).delete()
        for uid in manager_ids:
            db.session.add(UserOutlet(user_id=uid, outlet_id=outlet.id, created_by=caller.id))

    if errors:
        return error_response('Validation failed.', 400, errors=errors, code='VALIDATION_ERROR')

    db.session.commit()
    return success_response(data=outlet.to_dict(include_managers=True), message='Outlet updated successfully.')


@outlets_bp.route('/<int:outlet_id>/status', methods=['PATCH'])
@require_company_user
@require_permission('outlet.toggle_status')
def toggle_outlet_status(outlet_id):
    caller = g.current_user
    outlet = db.session.get(Outlet, outlet_id)
    access_err = _check_outlet_access(outlet, caller)
    if access_err:
        return access_err

    data = request.get_json(silent=True) or {}
    if 'is_active' in data and isinstance(data['is_active'], bool):
        outlet.is_active = data['is_active']
    else:
        outlet.is_active = not outlet.is_active

    db.session.commit()
    state = 'activated' if outlet.is_active else 'deactivated'
    return success_response(data=outlet.to_dict(include_managers=True), message=f'Outlet {state} successfully.')


@outlets_bp.route('/<int:outlet_id>/managers', methods=['GET'])
@require_company_user
@require_permission('outlet.view', 'outlet.assign_manager')
def list_outlet_managers(outlet_id):
    caller = g.current_user
    outlet = db.session.get(Outlet, outlet_id)
    access_err = _check_outlet_access(outlet, caller)
    if access_err:
        return access_err
    return success_response(data={'outlet_id': outlet.id, 'managers': outlet.to_dict(include_managers=True)['managers']})


@outlets_bp.route('/<int:outlet_id>/managers', methods=['PUT'])
@require_company_user
@require_permission('outlet.assign_manager')
def assign_outlet_managers(outlet_id):
    caller = g.current_user
    outlet = db.session.get(Outlet, outlet_id)
    access_err = _check_outlet_access(outlet, caller)
    if access_err:
        return access_err

    data = request.get_json(silent=True) or {}
    raw_ids = data.get('manager_ids') if 'manager_ids' in data else data.get('user_ids', [])
    manager_ids, mgr_err = _validate_company_users(caller.company_id, raw_ids)
    if mgr_err:
        msg, code = mgr_err
        return error_response(msg, code, errors={'manager_ids': msg}, code='INVALID_OUTLET_MANAGER')

    UserOutlet.query.filter_by(outlet_id=outlet.id).delete()
    for uid in manager_ids:
        db.session.add(UserOutlet(user_id=uid, outlet_id=outlet.id, created_by=caller.id))

    db.session.commit()
    return success_response(
        data=outlet.to_dict(include_managers=True),
        message='Outlet managers updated successfully.',
    )
