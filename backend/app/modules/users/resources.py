from flask import g, request
from sqlalchemy import or_

from app.extensions import db
from app.modules.outlets.models import Outlet, UserOutlet
from app.modules.roles.models import Role
from app.modules.users.models import User
from app.modules.users.schemas import UserCreateSchema, UserOutletsSchema, UserUpdateSchema
from app.utils.auth_guard import (
    reject_cross_company_payload,
    require_company_user,
    require_permission,
)
from app.utils.resource import BaseResource, ModelResource
from app.utils.schema import StatusToggleSchema
from app.utils.validators import clean_str, parse_int_list, parse_status_filter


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


class UserListResource(ModelResource):
    model = User
    sort_map = {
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
    }
    default_order = [User.created_at.desc(), User.id.desc()]

    def get_base_query(self):
        return User.query.filter_by(company_id=g.current_user.company_id)

    def apply_filters(self, query):
        search = clean_str(request.args.get('search'))
        status_filter = parse_status_filter(request.args.get('status'))
        role_id_raw = request.args.get('role_id')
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
            query = query.filter(User.role_id == int(role_id_raw))
        return query

    def serialize_item(self, item):
        return item.to_dict(include_outlets=True)

    @require_company_user
    @require_permission('user.view', 'outlet.assign_manager')
    def get(self):
        role_id_raw = request.args.get('role_id')
        if role_id_raw not in (None, ''):
            try:
                int(role_id_raw)
            except (TypeError, ValueError):
                return self.fail('Invalid role_id filter.', 400, code='VALIDATION_ERROR')
        return self.ok(data=self.paginated_list())

    @require_company_user
    @require_permission('user.create')
    def post(self):
        caller = g.current_user
        raw = self.get_json()
        cross_err = reject_cross_company_payload(raw, caller)
        if cross_err:
            return cross_err

        data = self.load_schema(UserCreateSchema, data=raw)
        email = data['email'].lower()

        role = db.session.get(Role, data['role_id'])
        if not role or role.company_id != caller.company_id or role.code == 'SUPER_ADMIN':
            return self.fail('Validation failed.', 400, errors={'role_id': 'Selected role is invalid for your company.'}, code='VALIDATION_ERROR')
        if not role.is_active:
            return self.fail('Validation failed.', 400, errors={'role_id': 'Selected role is inactive.'}, code='VALIDATION_ERROR')

        if User.query.filter(db.func.lower(User.email) == email).first():
            return self.fail(
                'A user with this email already exists.',
                409,
                errors={'email': 'Duplicate email address.'},
                code='DUPLICATE_EMAIL',
            )

        manager_id, mgr_err = _validate_manager_assignment(caller.company_id, data.get('manager_id'))
        if mgr_err:
            msg, code = mgr_err
            return self.fail(msg, code, errors={'manager_id': msg}, code='INVALID_MANAGER')

        outlet_ids = []
        if data.get('outlet_ids') is not None:
            outlet_ids, outlet_err = _validate_company_outlets(caller.company_id, data['outlet_ids'])
            if outlet_err:
                msg, code = outlet_err
                return self.fail(msg, code, errors={'outlet_ids': msg}, code='INVALID_OUTLET_MAPPING')

        new_user = User(
            company_id=caller.company_id,
            role_id=role.id,
            manager_id=manager_id,
            name=data['name'],
            email=email,
            phone=clean_str(data.get('phone')),
            is_active=bool(data.get('is_active', True)),
            created_by=caller.id,
        )
        new_user.set_password(data['password'])
        db.session.add(new_user)
        db.session.flush()

        for oid in outlet_ids:
            db.session.add(UserOutlet(user_id=new_user.id, outlet_id=oid, created_by=caller.id))

        db.session.commit()
        return self.created(data=new_user.to_dict(include_outlets=True), message='User created successfully.')


class UserManagersResource(BaseResource):
    @require_company_user
    @require_permission('user.view', 'user.create', 'user.update', 'user.assign_manager')
    def get(self):
        caller = g.current_user
        exclude_id_raw = request.args.get('exclude_user_id')
        query = User.query.filter_by(company_id=caller.company_id, is_active=True)
        if exclude_id_raw not in (None, ''):
            try:
                query = query.filter(User.id != int(exclude_id_raw))
            except (TypeError, ValueError):
                pass
        managers = query.order_by(User.name.asc()).all()
        return self.ok(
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


class UserDetailResource(BaseResource):
    @require_company_user
    @require_permission('user.view')
    def get(self, user_id):
        user = db.session.get(User, user_id)
        if not user or user.company_id != g.current_user.company_id:
            return self.fail('User not found.', 404, code='NOT_FOUND')
        return self.ok(data=user.to_dict(include_outlets=True))

    @require_company_user
    @require_permission('user.update', 'user.assign_manager')
    def patch(self, user_id):
        caller = g.current_user
        user = db.session.get(User, user_id)
        if not user or user.company_id != caller.company_id:
            return self.fail('User not found.', 404, code='NOT_FOUND')

        raw = self.get_json()
        cross_err = reject_cross_company_payload(raw, caller)
        if cross_err:
            return cross_err

        data = self.load_schema(UserUpdateSchema, data=raw, partial=True)
        errors = {}

        if 'name' in data:
            user.name = data['name']

        if 'email' in data:
            email = data['email'].lower()
            dup = User.query.filter(db.func.lower(User.email) == email, User.id != user.id).first()
            if dup:
                errors['email'] = 'Email is already in use by another user.'
            else:
                user.email = email

        if 'phone' in data:
            user.phone = clean_str(data['phone'])

        if data.get('password'):
            user.set_password(data['password'])

        if 'role_id' in data:
            role = db.session.get(Role, data['role_id'])
            if not role or role.company_id != caller.company_id or role.code == 'SUPER_ADMIN':
                errors['role_id'] = 'Selected role is invalid for your company.'
            elif not role.is_active:
                errors['role_id'] = 'Selected role is inactive.'
            else:
                user.role_id = role.id

        if 'manager_id' in data:
            manager_id, mgr_err = _validate_manager_assignment(
                caller.company_id,
                data['manager_id'],
                target_user_id=user.id,
            )
            if mgr_err:
                msg, code = mgr_err
                return self.fail(msg, code, errors={'manager_id': msg}, code='INVALID_MANAGER')
            user.manager_id = manager_id

        if 'outlet_ids' in data and data['outlet_ids'] is not None:
            outlet_ids, outlet_err = _validate_company_outlets(caller.company_id, data['outlet_ids'])
            if outlet_err:
                msg, code = outlet_err
                return self.fail(msg, code, errors={'outlet_ids': msg}, code='INVALID_OUTLET_MAPPING')
            UserOutlet.query.filter_by(user_id=user.id).delete()
            for oid in outlet_ids:
                db.session.add(UserOutlet(user_id=user.id, outlet_id=oid, created_by=caller.id))

        if 'is_active' in data:
            if user.id == caller.id and not data['is_active']:
                errors['is_active'] = 'You cannot deactivate your own account.'
            else:
                user.is_active = data['is_active']

        if errors:
            return self.fail('Validation failed.', 400, errors=errors, code='VALIDATION_ERROR')

        db.session.commit()
        return self.ok(data=user.to_dict(include_outlets=True), message='User updated successfully.')


class UserStatusResource(BaseResource):
    @require_company_user
    @require_permission('user.toggle_status')
    def patch(self, user_id):
        caller = g.current_user
        user = db.session.get(User, user_id)
        if not user or user.company_id != caller.company_id:
            return self.fail('User not found.', 404, code='NOT_FOUND')

        data = self.load_schema(StatusToggleSchema, partial=True)
        new_status = data['is_active'] if data.get('is_active') is not None else (not user.is_active)
        if user.id == caller.id and not new_status:
            return self.fail('You cannot deactivate your own account.', 400, code='SELF_DEACTIVATION_FORBIDDEN')

        user.is_active = new_status
        db.session.commit()
        state = 'activated' if user.is_active else 'deactivated'
        return self.ok(data=user.to_dict(include_outlets=True), message=f'User {state} successfully.')


class UserOutletsResource(BaseResource):
    @require_company_user
    @require_permission('outlet.assign_manager', 'user.update')
    def put(self, user_id):
        caller = g.current_user
        user = db.session.get(User, user_id)
        if not user or user.company_id != caller.company_id:
            return self.fail('User not found.', 404, code='NOT_FOUND')

        data = self.load_schema(UserOutletsSchema, partial=True)
        outlet_ids, outlet_err = _validate_company_outlets(caller.company_id, data.get('outlet_ids', []))
        if outlet_err:
            msg, code = outlet_err
            return self.fail(msg, code, errors={'outlet_ids': msg}, code='INVALID_OUTLET_MAPPING')

        UserOutlet.query.filter_by(user_id=user.id).delete()
        for oid in outlet_ids:
            db.session.add(UserOutlet(user_id=user.id, outlet_id=oid, created_by=caller.id))

        db.session.commit()
        return self.ok(data=user.to_dict(include_outlets=True), message='User outlet assignments updated.')
