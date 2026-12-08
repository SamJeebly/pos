from flask import Blueprint, g, request
from sqlalchemy import or_

from app.common.auth_guard import (
    get_allowed_outlet_ids,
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
)
from app.extensions import db
from app.modules.outlets.models import Outlet
from app.modules.riders.models import Rider, RiderOutlet

riders_bp = Blueprint('riders', __name__, url_prefix='/api/riders')


def _validate_rider_outlets(company_id: int, caller, raw_outlet_ids, required: bool):
    outlet_ids, parse_err = parse_int_list(raw_outlet_ids, field_name='outlet_ids')
    if parse_err:
        return None, (parse_err, 400)

    if required and len(outlet_ids) == 0:
        return None, ('OUTLET_LINKED riders require at least one mapped outlet.', 400)

    if not outlet_ids:
        return [], None

    outlets = Outlet.query.filter(Outlet.id.in_(outlet_ids)).all()
    if len(outlets) != len(outlet_ids):
        return None, ('One or more selected outlets do not exist.', 400)

    allowed_ids = get_allowed_outlet_ids(caller)
    for outlet in outlets:
        if outlet.company_id != company_id:
            return None, ('Cross-company rider-outlet mapping is forbidden.', 403)
        if allowed_ids is not None and outlet.id not in allowed_ids:
            return None, ('You can only map riders to outlets assigned to you.', 403)

    return outlet_ids, None


def _check_rider_access(rider: Rider, caller):
    if not rider or rider.company_id != caller.company_id:
        return error_response('Rider not found.', 404, code='NOT_FOUND')

    allowed_ids = get_allowed_outlet_ids(caller)
    if allowed_ids is not None:
        if rider.category == Rider.CATEGORY_OUTLET_LINKED:
            if not any(oid in allowed_ids for oid in rider.outlet_ids):
                return error_response(
                    'Access denied. This rider is not mapped to any of your assigned outlets.',
                    403,
                    code='OUTLET_SCOPE_DENIED',
                )
        else:
            # OPEN riders are company-level; outlet managers can view OPEN riders or restrict?
            # Allow viewing company-level OPEN riders, while OUTLET_LINKED are strictly outlet-scoped.
            pass
    return None


@riders_bp.route('', methods=['GET'])
@require_company_user
@require_permission('rider.view')
def list_riders():
    caller = g.current_user
    search = clean_str(request.args.get('search'))
    category = clean_str(request.args.get('category'))
    status_filter = parse_status_filter(request.args.get('status'))
    outlet_id_raw = request.args.get('outlet_id')

    allowed_ids = get_allowed_outlet_ids(caller)
    query = Rider.query.filter_by(company_id=caller.company_id)

    if allowed_ids is not None:
        if allowed_ids:
            # Outlet manager sees OUTLET_LINKED riders mapped to their outlets + company-level OPEN riders
            query = query.outerjoin(RiderOutlet, RiderOutlet.rider_id == Rider.id).filter(
                or_(
                    Rider.category == Rider.CATEGORY_OPEN,
                    RiderOutlet.outlet_id.in_(allowed_ids),
                )
            ).distinct()
        else:
            query = query.filter(Rider.category == Rider.CATEGORY_OPEN)

    if category:
        cat_upper = category.upper()
        if cat_upper not in Rider.VALID_CATEGORIES:
            return error_response('Invalid category filter. Use OPEN or OUTLET_LINKED.', 400, code='VALIDATION_ERROR')
        query = query.filter(Rider.category == cat_upper)

    if outlet_id_raw not in (None, ''):
        try:
            oid = int(outlet_id_raw)
        except (TypeError, ValueError):
            return error_response('Invalid outlet_id filter.', 400, code='VALIDATION_ERROR')
        outlet = db.session.get(Outlet, oid)
        if not outlet or outlet.company_id != caller.company_id:
            return error_response('Outlet not found.', 404, code='NOT_FOUND')
        if allowed_ids is not None and oid not in allowed_ids:
            return error_response('Access denied to unassigned outlet.', 403, code='OUTLET_SCOPE_DENIED')
        query = query.filter(Rider.outlet_mappings.any(RiderOutlet.outlet_id == oid))

    if search:
        pattern = f'%{search}%'
        query = query.filter(
            or_(
                Rider.name.ilike(pattern),
                Rider.phone.ilike(pattern),
                Rider.email.ilike(pattern),
                Rider.vehicle_number.ilike(pattern),
            )
        )
    if status_filter is not None:
        query = query.filter(Rider.is_active.is_(status_filter))

    query = apply_sorting(
        query,
        {
            'name': Rider.name,
            'phone': Rider.phone,
            'vehicle_type': Rider.vehicle_type,
            'vehicle_number': Rider.vehicle_number,
            'category': Rider.category,
            'status': Rider.is_active,
            'is_active': Rider.is_active,
            'created_at': Rider.created_at,
        },
        [Rider.created_at.desc(), Rider.id.desc()],
    )
    result = paginate_query(query, lambda r: r.to_dict())
    return success_response(data=result)


@riders_bp.route('', methods=['POST'])
@require_company_user
@require_permission('rider.create')
def create_rider():
    caller = g.current_user
    data = request.get_json(silent=True) or {}

    cross_err = reject_cross_company_payload(data, caller)
    if cross_err:
        return cross_err

    name = clean_str(data.get('name'))
    phone = clean_str(data.get('phone'))
    email = clean_str(data.get('email'))
    category = clean_str(data.get('category'))

    errors = {}
    if not name:
        errors['name'] = 'Rider name is required.'
    if not phone:
        errors['phone'] = 'Rider phone is required.'
    if email:
        ok_email, email_or_err = validate_email_value(email)
        if not ok_email:
            errors['email'] = email_or_err
        else:
            email = email_or_err

    if not category:
        errors['category'] = 'Rider category is required (OPEN or OUTLET_LINKED).'
    else:
        category = category.upper()
        if category not in Rider.VALID_CATEGORIES:
            errors['category'] = 'Category must be either OPEN or OUTLET_LINKED.'

    if errors:
        return error_response('Validation failed.', 400, errors=errors, code='VALIDATION_ERROR')

    outlet_ids = []
    if category == Rider.CATEGORY_OUTLET_LINKED:
        outlet_ids, outlet_err = _validate_rider_outlets(
            caller.company_id,
            caller,
            data.get('outlet_ids'),
            required=True,
        )
        if outlet_err:
            msg, code = outlet_err
            return error_response(msg, code, errors={'outlet_ids': msg}, code='INVALID_OUTLET_MAPPING')

    rider = Rider(
        company_id=caller.company_id,
        name=name,
        phone=phone,
        email=email,
        vehicle_type=clean_str(data.get('vehicle_type')),
        vehicle_number=clean_str(data.get('vehicle_number')),
        category=category,
        is_active=bool(data.get('is_active', True)),
        created_by=caller.id,
    )
    db.session.add(rider)
    db.session.flush()

    for oid in outlet_ids:
        db.session.add(RiderOutlet(rider_id=rider.id, outlet_id=oid, created_by=caller.id))

    db.session.commit()
    return success_response(data=rider.to_dict(), message='Rider created successfully.', status_code=201)


@riders_bp.route('/<int:rider_id>', methods=['GET'])
@require_company_user
@require_permission('rider.view')
def get_rider(rider_id):
    caller = g.current_user
    rider = db.session.get(Rider, rider_id)
    access_err = _check_rider_access(rider, caller)
    if access_err:
        return access_err
    return success_response(data=rider.to_dict())


@riders_bp.route('/<int:rider_id>', methods=['PATCH'])
@require_company_user
@require_permission('rider.update')
def update_rider(rider_id):
    caller = g.current_user
    rider = db.session.get(Rider, rider_id)
    access_err = _check_rider_access(rider, caller)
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
            errors['name'] = 'Rider name cannot be empty.'
        else:
            rider.name = name

    if 'phone' in data:
        phone = clean_str(data.get('phone'))
        if not phone:
            errors['phone'] = 'Rider phone cannot be empty.'
        else:
            rider.phone = phone

    if 'email' in data:
        email = clean_str(data.get('email'))
        if email:
            ok_email, email_or_err = validate_email_value(email)
            if not ok_email:
                errors['email'] = email_or_err
            else:
                rider.email = email_or_err
        else:
            rider.email = None

    if 'vehicle_type' in data:
        rider.vehicle_type = clean_str(data.get('vehicle_type'))

    if 'vehicle_number' in data:
        rider.vehicle_number = clean_str(data.get('vehicle_number'))

    target_category = rider.category
    if 'category' in data:
        cat = clean_str(data.get('category'))
        if not cat or cat.upper() not in Rider.VALID_CATEGORIES:
            errors['category'] = 'Category must be either OPEN or OUTLET_LINKED.'
        else:
            target_category = cat.upper()

    if 'is_active' in data and isinstance(data['is_active'], bool):
        rider.is_active = data['is_active']

    if errors:
        return error_response('Validation failed.', 400, errors=errors, code='VALIDATION_ERROR')

    if target_category == Rider.CATEGORY_OPEN:
        rider.category = Rider.CATEGORY_OPEN
        RiderOutlet.query.filter_by(rider_id=rider.id).delete()
    else:
        raw_outlet_ids = data.get('outlet_ids') if 'outlet_ids' in data else rider.outlet_ids
        outlet_ids, outlet_err = _validate_rider_outlets(
            caller.company_id,
            caller,
            raw_outlet_ids,
            required=True,
        )
        if outlet_err:
            msg, code = outlet_err
            return error_response(msg, code, errors={'outlet_ids': msg}, code='INVALID_OUTLET_MAPPING')
        rider.category = Rider.CATEGORY_OUTLET_LINKED
        RiderOutlet.query.filter_by(rider_id=rider.id).delete()
        for oid in outlet_ids:
            db.session.add(RiderOutlet(rider_id=rider.id, outlet_id=oid, created_by=caller.id))

    db.session.commit()
    return success_response(data=rider.to_dict(), message='Rider updated successfully.')


@riders_bp.route('/<int:rider_id>/status', methods=['PATCH'])
@require_company_user
@require_permission('rider.toggle_status')
def toggle_rider_status(rider_id):
    caller = g.current_user
    rider = db.session.get(Rider, rider_id)
    access_err = _check_rider_access(rider, caller)
    if access_err:
        return access_err

    data = request.get_json(silent=True) or {}
    if 'is_active' in data and isinstance(data['is_active'], bool):
        rider.is_active = data['is_active']
    else:
        rider.is_active = not rider.is_active

    db.session.commit()
    state = 'activated' if rider.is_active else 'deactivated'
    return success_response(data=rider.to_dict(), message=f'Rider {state} successfully.')


@riders_bp.route('/<int:rider_id>/outlets', methods=['PUT'])
@require_company_user
@require_permission('rider.assign_outlet', 'rider.update')
def update_rider_outlets(rider_id):
    caller = g.current_user
    rider = db.session.get(Rider, rider_id)
    access_err = _check_rider_access(rider, caller)
    if access_err:
        return access_err

    if rider.category != Rider.CATEGORY_OUTLET_LINKED:
        return error_response(
            'Outlet mappings apply only to OUTLET_LINKED riders. Change category to OUTLET_LINKED first.',
            400,
            code='RIDER_NOT_OUTLET_LINKED',
        )

    data = request.get_json(silent=True) or {}
    outlet_ids, outlet_err = _validate_rider_outlets(
        caller.company_id,
        caller,
        data.get('outlet_ids'),
        required=True,
    )
    if outlet_err:
        msg, code = outlet_err
        return error_response(msg, code, errors={'outlet_ids': msg}, code='INVALID_OUTLET_MAPPING')

    RiderOutlet.query.filter_by(rider_id=rider.id).delete()
    for oid in outlet_ids:
        db.session.add(RiderOutlet(rider_id=rider.id, outlet_id=oid, created_by=caller.id))

    db.session.commit()
    return success_response(data=rider.to_dict(), message='Rider outlet mappings updated successfully.')
