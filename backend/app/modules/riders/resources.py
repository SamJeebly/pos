from flask import g, request
from sqlalchemy import or_

from app.extensions import db
from app.modules.outlets.models import Outlet
from app.modules.riders.models import Rider, RiderOutlet
from app.modules.riders.schemas import RiderCreateSchema, RiderOutletsSchema, RiderUpdateSchema
from app.utils.auth_guard import (
    get_allowed_outlet_ids,
    reject_cross_company_payload,
    require_company_user,
    require_permission,
)
from app.utils.resource import BaseResource, ModelResource
from app.utils.responses import error_response
from app.utils.schema import StatusToggleSchema
from app.utils.validators import clean_str, parse_int_list, parse_status_filter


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
    if allowed_ids is not None and rider.category == Rider.CATEGORY_OUTLET_LINKED:
        if not any(oid in allowed_ids for oid in rider.outlet_ids):
            return error_response(
                'Access denied. This rider is not mapped to any of your assigned outlets.',
                403,
                code='OUTLET_SCOPE_DENIED',
            )
    return None


class RiderListResource(ModelResource):
    model = Rider
    sort_map = {
        'name': Rider.name,
        'phone': Rider.phone,
        'vehicle_type': Rider.vehicle_type,
        'vehicle_number': Rider.vehicle_number,
        'category': Rider.category,
        'status': Rider.is_active,
        'is_active': Rider.is_active,
        'created_at': Rider.created_at,
    }
    default_order = [Rider.created_at.desc(), Rider.id.desc()]

    def get_base_query(self):
        caller = g.current_user
        allowed_ids = get_allowed_outlet_ids(caller)
        query = Rider.query.filter_by(company_id=caller.company_id)
        if allowed_ids is not None:
            if allowed_ids:
                query = query.outerjoin(RiderOutlet, RiderOutlet.rider_id == Rider.id).filter(
                    or_(
                        Rider.category == Rider.CATEGORY_OPEN,
                        RiderOutlet.outlet_id.in_(allowed_ids),
                    )
                ).distinct()
            else:
                query = query.filter(Rider.category == Rider.CATEGORY_OPEN)
        return query

    def apply_filters(self, query):
        search = clean_str(request.args.get('search'))
        category = clean_str(request.args.get('category'))
        status_filter = parse_status_filter(request.args.get('status'))
        outlet_id_raw = request.args.get('outlet_id')

        if category:
            query = query.filter(Rider.category == category.upper())
        if outlet_id_raw not in (None, ''):
            query = query.filter(Rider.outlet_mappings.any(RiderOutlet.outlet_id == int(outlet_id_raw)))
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
        return query

    @require_company_user
    @require_permission('rider.view')
    def get(self):
        caller = g.current_user
        category = clean_str(request.args.get('category'))
        if category and category.upper() not in Rider.VALID_CATEGORIES:
            return self.fail('Invalid category filter. Use OPEN or OUTLET_LINKED.', 400, code='VALIDATION_ERROR')

        outlet_id_raw = request.args.get('outlet_id')
        if outlet_id_raw not in (None, ''):
            try:
                oid = int(outlet_id_raw)
            except (TypeError, ValueError):
                return self.fail('Invalid outlet_id filter.', 400, code='VALIDATION_ERROR')
            outlet = db.session.get(Outlet, oid)
            if not outlet or outlet.company_id != caller.company_id:
                return self.fail('Outlet not found.', 404, code='NOT_FOUND')
            allowed_ids = get_allowed_outlet_ids(caller)
            if allowed_ids is not None and oid not in allowed_ids:
                return self.fail('Access denied to unassigned outlet.', 403, code='OUTLET_SCOPE_DENIED')

        return self.ok(data=self.paginated_list())

    @require_company_user
    @require_permission('rider.create')
    def post(self):
        caller = g.current_user
        raw = self.get_json()
        cross_err = reject_cross_company_payload(raw, caller)
        if cross_err:
            return cross_err

        data = self.load_schema(RiderCreateSchema, data=raw)
        category = data['category'].upper()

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
                return self.fail(msg, code, errors={'outlet_ids': msg}, code='INVALID_OUTLET_MAPPING')

        rider = Rider(
            company_id=caller.company_id,
            name=data['name'],
            phone=data['phone'],
            email=data['email'].lower() if data.get('email') else None,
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
        return self.created(data=rider.to_dict(), message='Rider created successfully.')


class RiderDetailResource(BaseResource):
    @require_company_user
    @require_permission('rider.view')
    def get(self, rider_id):
        rider = db.session.get(Rider, rider_id)
        access_err = _check_rider_access(rider, g.current_user)
        if access_err:
            return access_err
        return self.ok(data=rider.to_dict())

    @require_company_user
    @require_permission('rider.update')
    def patch(self, rider_id):
        caller = g.current_user
        rider = db.session.get(Rider, rider_id)
        access_err = _check_rider_access(rider, caller)
        if access_err:
            return access_err

        raw = self.get_json()
        cross_err = reject_cross_company_payload(raw, caller)
        if cross_err:
            return cross_err

        data = self.load_schema(RiderUpdateSchema, data=raw, partial=True)

        if 'name' in data:
            rider.name = data['name']
        if 'phone' in data:
            rider.phone = data['phone']
        if 'email' in data:
            rider.email = data['email'].lower() if data['email'] else None
        if 'vehicle_type' in data:
            rider.vehicle_type = clean_str(data['vehicle_type'])
        if 'vehicle_number' in data:
            rider.vehicle_number = clean_str(data['vehicle_number'])
        if 'is_active' in data:
            rider.is_active = data['is_active']

        target_category = data['category'].upper() if 'category' in data else rider.category
        if target_category == Rider.CATEGORY_OPEN:
            rider.category = Rider.CATEGORY_OPEN
            RiderOutlet.query.filter_by(rider_id=rider.id).delete()
        else:
            raw_outlet_ids = data['outlet_ids'] if 'outlet_ids' in data else rider.outlet_ids
            outlet_ids, outlet_err = _validate_rider_outlets(
                caller.company_id,
                caller,
                raw_outlet_ids,
                required=True,
            )
            if outlet_err:
                msg, code = outlet_err
                return self.fail(msg, code, errors={'outlet_ids': msg}, code='INVALID_OUTLET_MAPPING')
            rider.category = Rider.CATEGORY_OUTLET_LINKED
            RiderOutlet.query.filter_by(rider_id=rider.id).delete()
            for oid in outlet_ids:
                db.session.add(RiderOutlet(rider_id=rider.id, outlet_id=oid, created_by=caller.id))

        db.session.commit()
        return self.ok(data=rider.to_dict(), message='Rider updated successfully.')


class RiderStatusResource(BaseResource):
    @require_company_user
    @require_permission('rider.toggle_status')
    def patch(self, rider_id):
        rider = db.session.get(Rider, rider_id)
        access_err = _check_rider_access(rider, g.current_user)
        if access_err:
            return access_err

        data = self.load_schema(StatusToggleSchema, partial=True)
        rider.is_active = data['is_active'] if data.get('is_active') is not None else (not rider.is_active)
        db.session.commit()
        state = 'activated' if rider.is_active else 'deactivated'
        return self.ok(data=rider.to_dict(), message=f'Rider {state} successfully.')


class RiderOutletsResource(BaseResource):
    @require_company_user
    @require_permission('rider.assign_outlet', 'rider.update')
    def put(self, rider_id):
        caller = g.current_user
        rider = db.session.get(Rider, rider_id)
        access_err = _check_rider_access(rider, caller)
        if access_err:
            return access_err

        if rider.category != Rider.CATEGORY_OUTLET_LINKED:
            return self.fail(
                'Outlet mappings apply only to OUTLET_LINKED riders. Change category to OUTLET_LINKED first.',
                400,
                code='RIDER_NOT_OUTLET_LINKED',
            )

        data = self.load_schema(RiderOutletsSchema)
        outlet_ids, outlet_err = _validate_rider_outlets(
            caller.company_id,
            caller,
            data['outlet_ids'],
            required=True,
        )
        if outlet_err:
            msg, code = outlet_err
            return self.fail(msg, code, errors={'outlet_ids': msg}, code='INVALID_OUTLET_MAPPING')

        RiderOutlet.query.filter_by(rider_id=rider.id).delete()
        for oid in outlet_ids:
            db.session.add(RiderOutlet(rider_id=rider.id, outlet_id=oid, created_by=caller.id))

        db.session.commit()
        return self.ok(data=rider.to_dict(), message='Rider outlet mappings updated successfully.')
