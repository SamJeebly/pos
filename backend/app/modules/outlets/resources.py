from flask import g, request
from sqlalchemy import or_

from app.extensions import db
from app.modules.outlets.models import Outlet, UserOutlet
from app.modules.outlets.schemas import OutletCreateSchema, OutletManagersSchema, OutletUpdateSchema
from app.modules.users.models import User
from app.utils.auth_guard import (
    get_allowed_outlet_ids,
    reject_cross_company_payload,
    require_company_user,
    require_permission,
)
from app.utils.resource import BaseResource, ModelResource
from app.utils.responses import error_response
from app.utils.schema import StatusToggleSchema
from app.utils.validators import clean_str, parse_int_list, parse_status_filter, slugify_code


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


class OutletListResource(ModelResource):
    model = Outlet
    sort_map = {
        'name': Outlet.name,
        'code': Outlet.code,
        'city': Outlet.city,
        'phone': Outlet.phone,
        'status': Outlet.is_active,
        'is_active': Outlet.is_active,
        'created_at': Outlet.created_at,
    }
    default_order = [Outlet.created_at.desc(), Outlet.id.desc()]

    def get_base_query(self):
        caller = g.current_user
        query = Outlet.query.filter_by(company_id=caller.company_id)
        allowed_ids = get_allowed_outlet_ids(caller)
        if allowed_ids is not None:
            query = query.filter(Outlet.id.in_(allowed_ids)) if allowed_ids else query.filter(False)
        return query

    def apply_filters(self, query):
        search = clean_str(request.args.get('search'))
        status_filter = parse_status_filter(request.args.get('status'))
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
        return query

    def serialize_item(self, item):
        return item.to_dict(include_managers=True)

    @require_company_user
    @require_permission('outlet.view', 'rider.create', 'rider.update', 'rider.assign_outlet')
    def get(self):
        return self.ok(data=self.paginated_list())

    @require_company_user
    @require_permission('outlet.create')
    def post(self):
        caller = g.current_user
        raw = self.get_json()
        cross_err = reject_cross_company_payload(raw, caller)
        if cross_err:
            return cross_err

        data = self.load_schema(OutletCreateSchema, data=raw)
        dup = Outlet.query.filter(
            Outlet.company_id == caller.company_id,
            db.func.lower(Outlet.name) == data['name'].lower(),
        ).first()
        if dup:
            return self.fail(
                'An outlet with this name already exists in your company.',
                409,
                errors={'name': 'Duplicate outlet name.'},
                code='DUPLICATE_OUTLET',
            )

        manager_ids = []
        if data.get('manager_ids') is not None:
            manager_ids, mgr_err = _validate_company_users(caller.company_id, data['manager_ids'])
            if mgr_err:
                msg, code = mgr_err
                return self.fail(msg, code, errors={'manager_ids': msg}, code='INVALID_OUTLET_MANAGER')

        code_val = clean_str(data.get('code'))
        outlet = Outlet(
            company_id=caller.company_id,
            name=data['name'],
            code=code_val.upper() if code_val else slugify_code(data['name'], fallback='OUTLET'),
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
        return self.created(data=outlet.to_dict(include_managers=True), message='Outlet created successfully.')


class OutletDetailResource(BaseResource):
    @require_company_user
    @require_permission('outlet.view')
    def get(self, outlet_id):
        outlet = db.session.get(Outlet, outlet_id)
        access_err = _check_outlet_access(outlet, g.current_user)
        if access_err:
            return access_err
        return self.ok(data=outlet.to_dict(include_managers=True))

    @require_company_user
    @require_permission('outlet.update')
    def patch(self, outlet_id):
        caller = g.current_user
        outlet = db.session.get(Outlet, outlet_id)
        access_err = _check_outlet_access(outlet, caller)
        if access_err:
            return access_err

        raw = self.get_json()
        cross_err = reject_cross_company_payload(raw, caller)
        if cross_err:
            return cross_err

        data = self.load_schema(OutletUpdateSchema, data=raw, partial=True)

        if 'name' in data:
            dup = Outlet.query.filter(
                Outlet.company_id == caller.company_id,
                db.func.lower(Outlet.name) == data['name'].lower(),
                Outlet.id != outlet.id,
            ).first()
            if dup:
                return self.fail('Validation failed.', 400, errors={'name': 'Another outlet already uses this name.'}, code='VALIDATION_ERROR')
            outlet.name = data['name']

        if 'code' in data:
            code_val = clean_str(data['code'])
            outlet.code = code_val.upper() if code_val else None
        if 'address' in data:
            outlet.address = clean_str(data['address'])
        if 'city' in data:
            outlet.city = clean_str(data['city'])
        if 'phone' in data:
            outlet.phone = clean_str(data['phone'])
        if 'is_active' in data:
            outlet.is_active = data['is_active']

        if 'manager_ids' in data and data['manager_ids'] is not None:
            if not caller.is_company_admin and 'outlet.assign_manager' not in caller.permissions:
                return self.fail('Permission denied to assign outlet managers.', 403, code='PERMISSION_DENIED')
            manager_ids, mgr_err = _validate_company_users(caller.company_id, data['manager_ids'])
            if mgr_err:
                msg, code = mgr_err
                return self.fail(msg, code, errors={'manager_ids': msg}, code='INVALID_OUTLET_MANAGER')
            UserOutlet.query.filter_by(outlet_id=outlet.id).delete()
            for uid in manager_ids:
                db.session.add(UserOutlet(user_id=uid, outlet_id=outlet.id, created_by=caller.id))

        db.session.commit()
        return self.ok(data=outlet.to_dict(include_managers=True), message='Outlet updated successfully.')


class OutletStatusResource(BaseResource):
    @require_company_user
    @require_permission('outlet.toggle_status')
    def patch(self, outlet_id):
        outlet = db.session.get(Outlet, outlet_id)
        access_err = _check_outlet_access(outlet, g.current_user)
        if access_err:
            return access_err

        data = self.load_schema(StatusToggleSchema, partial=True)
        outlet.is_active = data['is_active'] if data.get('is_active') is not None else (not outlet.is_active)
        db.session.commit()
        state = 'activated' if outlet.is_active else 'deactivated'
        return self.ok(data=outlet.to_dict(include_managers=True), message=f'Outlet {state} successfully.')


class OutletManagersResource(BaseResource):
    @require_company_user
    @require_permission('outlet.view', 'outlet.assign_manager')
    def get(self, outlet_id):
        outlet = db.session.get(Outlet, outlet_id)
        access_err = _check_outlet_access(outlet, g.current_user)
        if access_err:
            return access_err
        return self.ok(data={'outlet_id': outlet.id, 'managers': outlet.to_dict(include_managers=True)['managers']})

    @require_company_user
    @require_permission('outlet.assign_manager')
    def put(self, outlet_id):
        caller = g.current_user
        outlet = db.session.get(Outlet, outlet_id)
        access_err = _check_outlet_access(outlet, caller)
        if access_err:
            return access_err

        data = self.load_schema(OutletManagersSchema, partial=True)
        manager_ids, mgr_err = _validate_company_users(caller.company_id, data.get('manager_ids', []))
        if mgr_err:
            msg, code = mgr_err
            return self.fail(msg, code, errors={'manager_ids': msg}, code='INVALID_OUTLET_MANAGER')

        UserOutlet.query.filter_by(outlet_id=outlet.id).delete()
        for uid in manager_ids:
            db.session.add(UserOutlet(user_id=uid, outlet_id=outlet.id, created_by=caller.id))

        db.session.commit()
        return self.ok(data=outlet.to_dict(include_managers=True), message='Outlet managers updated successfully.')
