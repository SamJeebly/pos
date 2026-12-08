from flask import g, request
from sqlalchemy import or_

from app.extensions import db
from app.modules.roles.models import Role, RolePermission
from app.modules.roles.schemas import RoleCreateSchema, RoleUpdateSchema
from app.utils.auth_guard import (
    reject_cross_company_payload,
    require_auth,
    require_company_user,
    require_permission,
)
from app.utils.permissions import get_catalogue_for_user
from app.utils.resource import BaseResource, ModelResource
from app.utils.schema import StatusToggleSchema
from app.utils.validators import clean_str, parse_status_filter, slugify_code


class PermissionCatalogueResource(BaseResource):
    decorators = [require_auth]

    def get(self):
        catalogue = get_catalogue_for_user(g.current_user.is_super_admin)
        return self.ok(data={'modules': catalogue})


class RoleListResource(ModelResource):
    model = Role
    default_per_page = 20
    sort_map = {
        'name': Role.name,
        'code': Role.code,
        'type': Role.is_system,
        'is_system': Role.is_system,
        'status': Role.is_active,
        'is_active': Role.is_active,
        'created_at': Role.created_at,
    }
    default_order = [Role.is_system.desc(), Role.name.asc()]

    def get_base_query(self):
        return Role.query.filter_by(company_id=g.current_user.company_id)

    def apply_filters(self, query):
        search = clean_str(request.args.get('search'))
        status_filter = parse_status_filter(request.args.get('status'))
        if search:
            pattern = f'%{search}%'
            query = query.filter(
                or_(
                    Role.name.ilike(pattern),
                    Role.code.ilike(pattern),
                    Role.description.ilike(pattern),
                )
            )
        if status_filter is not None:
            query = query.filter(Role.is_active.is_(status_filter))
        return query

    @require_company_user
    @require_permission('role.view', 'user.create', 'user.update')
    def get(self):
        return self.ok(data=self.paginated_list())

    @require_company_user
    @require_permission('role.create')
    def post(self):
        user = g.current_user
        raw = self.get_json()
        cross_err = reject_cross_company_payload(raw, user)
        if cross_err:
            return cross_err

        data = self.load_schema(RoleCreateSchema, data=raw)
        existing = Role.query.filter(
            Role.company_id == user.company_id,
            db.func.lower(Role.name) == data['name'].lower(),
        ).first()
        if existing:
            return self.fail(
                'A role with this name already exists in your company.',
                409,
                errors={'name': 'Duplicate role name.'},
                code='DUPLICATE_ROLE',
            )

        role = Role(
            company_id=user.company_id,
            name=data['name'],
            code=slugify_code(data['name'], fallback='CUSTOM_ROLE'),
            description=clean_str(data.get('description')),
            is_system=False,
            is_active=bool(data.get('is_active', True)),
            created_by=user.id,
        )
        db.session.add(role)
        db.session.flush()

        for perm_code in sorted(set(data['permissions'])):
            db.session.add(RolePermission(role_id=role.id, permission_code=perm_code))

        db.session.commit()
        return self.created(data=role.to_dict(), message='Custom role created successfully.')


class RoleDetailResource(BaseResource):
    @require_company_user
    @require_permission('role.view')
    def get(self, role_id):
        role = db.session.get(Role, role_id)
        if not role or role.company_id != g.current_user.company_id:
            return self.fail('Role not found.', 404, code='NOT_FOUND')
        return self.ok(data=role.to_dict())

    @require_company_user
    @require_permission('role.update')
    def patch(self, role_id):
        user = g.current_user
        role = db.session.get(Role, role_id)
        if not role or role.company_id != user.company_id:
            return self.fail('Role not found.', 404, code='NOT_FOUND')

        if role.is_system:
            return self.fail('System roles cannot be edited by company users.', 403, code='SYSTEM_ROLE_IMMUTABLE')

        raw = self.get_json()
        cross_err = reject_cross_company_payload(raw, user)
        if cross_err:
            return cross_err

        data = self.load_schema(RoleUpdateSchema, data=raw, partial=True)

        if 'name' in data:
            dup = Role.query.filter(
                Role.company_id == user.company_id,
                db.func.lower(Role.name) == data['name'].lower(),
                Role.id != role.id,
            ).first()
            if dup:
                return self.fail('Validation failed.', 400, errors={'name': 'Another role already uses this name.'}, code='VALIDATION_ERROR')
            role.name = data['name']
            role.code = slugify_code(data['name'], fallback='CUSTOM_ROLE')

        if 'description' in data:
            role.description = clean_str(data['description'])
        if 'is_active' in data:
            role.is_active = data['is_active']
        if 'permissions' in data:
            RolePermission.query.filter_by(role_id=role.id).delete()
            for perm_code in sorted(set(data['permissions'])):
                db.session.add(RolePermission(role_id=role.id, permission_code=perm_code))

        db.session.commit()
        return self.ok(data=role.to_dict(), message='Custom role updated successfully.')


class RoleStatusResource(BaseResource):
    @require_company_user
    @require_permission('role.toggle_status')
    def patch(self, role_id):
        role = db.session.get(Role, role_id)
        if not role or role.company_id != g.current_user.company_id:
            return self.fail('Role not found.', 404, code='NOT_FOUND')

        if role.is_system:
            return self.fail('System roles cannot be deactivated.', 403, code='SYSTEM_ROLE_IMMUTABLE')

        data = self.load_schema(StatusToggleSchema, partial=True)
        role.is_active = data['is_active'] if data.get('is_active') is not None else (not role.is_active)
        db.session.commit()
        state = 'activated' if role.is_active else 'deactivated'
        return self.ok(data=role.to_dict(), message=f'Role {state} successfully.')
